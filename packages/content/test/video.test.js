import assert from "node:assert/strict";
import test from "node:test";
import { ContentError, embedVideoUrl, parseVideoUrl, validateVideo, watchVideoUrl } from "../video.js";

test("convierte enlaces de YouTube y Vimeo en destinos de reproducción conocidos", () => {
  const youtube = parseVideoUrl("https://youtu.be/dQw4w9WgXcQ?t=20");
  assert.deepEqual(youtube, { provider: "youtube", id: "dQw4w9WgXcQ" });
  assert.equal(embedVideoUrl(youtube), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  const vimeo = parseVideoUrl("https://player.vimeo.com/video/12345");
  assert.equal(watchVideoUrl(vimeo), "https://vimeo.com/12345");
  assert.equal(validateVideo({ ...vimeo, title: " Guía " }).title, "Guía");
});

test("limita los videos al formato, origen y atributos previstos", () => {
  for (const url of ["https://youtube.com.example.org/watch?v=dQw4w9WgXcQ", "http://youtu.be/dQw4w9WgXcQ", "https://youtu.be/breve"]) {
    assert.throws(() => parseVideoUrl(url), ContentError);
  }
  assert.throws(() => validateVideo({ provider: "vimeo", id: "123", title: "Guía", extra: "valor" }), ContentError);
});
