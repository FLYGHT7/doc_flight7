import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("receive_docs", Path(__file__).with_name("receive-docs.py"))
receiver = importlib.util.module_from_spec(spec)
spec.loader.exec_module(receiver)


class PromotionTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        original_root = receiver.ROOT
        self.addCleanup(setattr, receiver, "ROOT", original_root)
        receiver.ROOT = Path(temporary.name)
        self.old = Path("releases") / ("1" * 40)
        self.new = Path("releases") / ("2" * 40)
        (receiver.ROOT / self.old).mkdir(parents=True)
        (receiver.ROOT / self.new).mkdir()
        receiver.activate(self.old, "current")

    def test_failed_probe_restores_active_release(self):
        with patch.object(receiver, "verify", side_effect=ValueError("probe failed")):
            with self.assertRaisesRegex(ValueError, "probe failed"):
                receiver.promote(self.new)
        self.assertEqual(receiver.pointer("current"), self.old)
        self.assertFalse((receiver.ROOT / ".pending-release").exists())

    def test_interrupted_switch_restores_previous_state(self):
        (receiver.ROOT / ".pending-release").write_text(json.dumps({
            "target": str(self.new),
            "current": str(self.old),
            "previous": None,
        }), encoding="utf-8")
        receiver.activate(self.new, "current")
        receiver.recover_interrupted_promotion()
        self.assertEqual(receiver.pointer("current"), self.old)
        self.assertIsNone(receiver.pointer("previous"))
        self.assertFalse((receiver.ROOT / ".pending-release").exists())

    def test_verified_promotion_preserves_rollback_target(self):
        with patch.object(receiver, "verify") as verify:
            receiver.promote(self.new)
        verify.assert_called_once_with(receiver.ROOT / self.new, self.new.name)
        self.assertEqual(receiver.pointer("current"), self.new)
        self.assertEqual(receiver.pointer("previous"), self.old)
