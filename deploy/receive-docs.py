#!/usr/bin/env python3
import fcntl
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import sys
import tarfile
import tempfile
from html.parser import HTMLParser
from urllib.parse import unquote, urljoin, urlsplit
from urllib.request import urlopen

ROOT = Path("/srv/flight7/docs")
LOOPBACK = "http://127.0.0.1:8091"
SHA = re.compile(r"[0-9a-f]{40}")
ROUTE = re.compile(r"/(?:proyectos/[a-z0-9-]+/(?:[a-z0-9-]+/)?)?")
MAX_SIZE = 1024**3


class Assets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = set()

    def handle_starttag(self, tag, attributes):
        attributes = dict(attributes)
        if tag in {"script", "img"} and attributes.get("src"):
            self.paths.add(attributes["src"])
        if tag == "link" and attributes.get("rel") == "stylesheet" and attributes.get("href"):
            self.paths.add(attributes["href"])


def unpack(target):
    total = 0
    with tarfile.open(fileobj=sys.stdin.buffer, mode="r|gz") as archive:
        for count, entry in enumerate(archive, 1):
            if count > 100_000:
                raise ValueError("El artefacto contiene demasiados archivos")
            name = PurePosixPath(entry.name)
            if name.is_absolute() or ".." in name.parts:
                raise ValueError("Ruta no permitida en el artefacto")
            output = target.joinpath(*name.parts)
            if entry.isdir():
                output.mkdir(parents=True, exist_ok=True)
            elif entry.isfile():
                total += entry.size
                if total > MAX_SIZE:
                    raise ValueError("El artefacto supera el tamaño permitido")
                output.parent.mkdir(parents=True, exist_ok=True)
                with archive.extractfile(entry) as source, output.open("xb") as dest:
                    shutil.copyfileobj(source, dest)
                output.chmod(0o644)
            else:
                raise ValueError("El artefacto contiene un tipo de archivo no permitido")


def activate(target, name):
    pointer = ROOT / name
    if target is None:
        pointer.unlink(missing_ok=True)
        return
    temporary = ROOT / f".{name}-{os.getpid()}"
    temporary.unlink(missing_ok=True)
    temporary.symlink_to(target)
    temporary.replace(pointer)


def pointer(name):
    link = ROOT / name
    if not link.is_symlink():
        return None
    return release_target(str(link.readlink()))


def release_target(value):
    if value is None:
        return None
    target = Path(value)
    if len(target.parts) != 2 or target.parts[0] != "releases" or not SHA.fullmatch(target.name):
        raise ValueError("La referencia de despliegue tiene un destino inesperado")
    return target


def recover_interrupted_promotion():
    journal = ROOT / ".pending-release"
    if not journal.exists():
        return
    transition = json.loads(journal.read_text(encoding="utf-8"))
    if pointer("current") == release_target(transition["target"]):
        activate(release_target(transition["current"]), "current")
        activate(release_target(transition["previous"]), "previous")
    journal.unlink()


def verify(release, revision):
    revision_file = release / "flight7-revision"
    if revision_file.read_text(encoding="utf-8").strip() != revision:
        raise ValueError("La revisión del artefacto no coincide con la solicitada")

    def digest(content):
        checksum = hashlib.sha256()
        while chunk := content.read(64 * 1024):
            checksum.update(chunk)
        return checksum.digest()

    def compare(url, path):
        # Actual bytes served must match the selected release, including assets.
        with urlopen(f"{LOOPBACK}{url}", timeout=10) as response:
            if response.geturl() != f"{LOOPBACK}{url}" or response.status != 200:
                raise ValueError(f"El sitio no respondió en la ruta esperada {url}")
            served = digest(response)
        with path.open("rb") as content:
            if digest(content) != served:
                raise ValueError(f"El sitio sirvió contenido de otra versión en {url}")

    compare("/flight7-revision", revision_file)
    routes = json.loads((release / "flight7-routes.json").read_text(encoding="utf-8"))
    if not isinstance(routes, list) or "/" not in routes or len(routes) > 500:
        raise ValueError("El manifiesto no declara la portada del portal")
    for route in routes:
        if not isinstance(route, str) or not ROUTE.fullmatch(route):
            raise ValueError("Ruta de verificación no válida")
        page = release / route.lstrip("/") / "index.html"
        compare(route, page)
        assets = Assets()
        assets.feed(page.read_text(encoding="utf-8"))
        for candidate in assets.paths:
            url = urlsplit(urljoin(f"{LOOPBACK}{route}", candidate))
            if url.netloc != urlsplit(LOOPBACK).netloc or url.scheme != "http":
                continue
            path = PurePosixPath(unquote(url.path))
            if ".." in path.parts:
                raise ValueError("Recurso estático fuera de la versión")
            compare(url.path, release.joinpath(*path.parts[1:]))


def promote(target):
    current = pointer("current")
    if target == current:
        verify(ROOT / target, target.name)
        return
    journal = ROOT / ".pending-release"
    pending = ROOT / f".pending-release-{os.getpid()}"
    previous = pointer("previous")
    as_string = lambda value: str(value) if value is not None else None
    pending.write_text(json.dumps({
        "target": str(target),
        "current": as_string(current),
        "previous": as_string(previous),
    }), encoding="utf-8")
    pending.replace(journal)
    try:
        activate(target, "current")
        verify(ROOT / target, target.name)
        activate(current, "previous")
    except Exception:
        recover_interrupted_promotion()
        raise
    journal.unlink()


def main():
    os.umask(0o022)
    ssh_command = os.environ.get("SSH_ORIGINAL_COMMAND")
    if ssh_command is None and sys.argv[1:] == ["--rollback"]:
        with (ROOT / ".deploy.lock").open("a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            recover_interrupted_promotion()
            previous = pointer("previous")
            if previous is None:
                raise ValueError("No hay una versión anterior disponible")
            promote(previous)
            print(f"Restaurada la revisión {previous.name}")
        return

    match = re.fullmatch(r"publish ([0-9a-f]{40})", ssh_command or "")
    if not match or len(sys.argv) != 1:
        raise ValueError("Comando de despliegue no autorizado")
    revision = match.group(1)
    target = Path("releases") / revision
    with (ROOT / ".deploy.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        recover_interrupted_promotion()
        with tempfile.TemporaryDirectory(dir=ROOT / "releases") as incoming:
            package = Path(incoming)
            unpack(package)
            if (package / "flight7-revision").read_text(encoding="utf-8").strip() != revision:
                raise ValueError("El artefacto declara una revisión diferente")
            if not (ROOT / target).exists():
                package.chmod(0o755)
                package.replace(ROOT / target)
        promote(target)
    print(f"Activada y verificada la revisión {revision}")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, tarfile.TarError) as error:
        sys.exit(str(error))
