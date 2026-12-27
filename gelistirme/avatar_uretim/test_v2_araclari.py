"""Eski üretim araçlarının yazma sınırı. Çizim üretmeden gerçek dosya yollarını sınar."""
import json
from pathlib import Path
from shutil import copy2
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

HERE = Path(__file__).resolve().parent
MANIFEST = HERE.parents[1] / 'public/av/pose/v2/manifest.json'


class PilotTest(unittest.TestCase):
    def test_pilot_and_reserved_layers(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            tools = root / 'gelistirme/avatar_uretim'
            (tools / 'v2_kiyafet').mkdir(parents=True)
            for name in ('v2_poz.py', 'v2_hayvan.py', 'v2_kiyafet/uyarla.py'):
                copy2(HERE / name, tools / name)
            live = root / 'public/av/pose/v2'
            live.mkdir(parents=True)
            copy2(MANIFEST, live)
            manifest = json.loads(MANIFEST.read_text())
            for record in manifest['poses']:
                for layer in record['garments'].values():
                    for value in layer.values():
                        if isinstance(value, str) and value.startswith('pose/v2/'):
                            (live / Path(value).name).write_bytes(b'current')

            def snapshot():
                return {file.name: file.read_bytes() for file in live.iterdir()}

            before = snapshot()
            # Çizim çağrılarını taklit et, paketleyicinin dosya ve manifest
            # kararları ile pack_pet çağrısı asıl kod yolundan geçsin.
            subprocess.run([sys.executable, '-B', '-c', """
from pathlib import Path
from unittest.mock import MagicMock
import v2_poz as pilot
import v2_hayvan as pets

layer = MagicMock()
layer.size = (512, 512)
layer.getchannel.return_value.getbbox.return_value = (0, 0, 60, 80)
layer.save.side_effect = lambda file, **kw: Path(file).write_bytes(b'pilot')
layer.copy.return_value = layer
layer.filter.return_value = layer
pilot.materials = lambda image: (layer, layer, layer, 100, 80)
pilot.mask_for_front = lambda *args: layer
pilot.register = lambda *args: layer
pilot.Image.open = MagicMock(return_value=layer)
pilot.Image.new = MagicMock(return_value=layer)
pilot.Image.composite = MagicMock(return_value=layer)
pilot.ImageChops.multiply = MagicMock(return_value=layer)
pilot.ImageDraw.Draw = MagicMock()
pets._separate = lambda animal: (layer, layer, layer, (5, 10))
pilot.build()
layer.save.side_effect = lambda file, **kw: Path(file).write_bytes(b'pet-cli')
pets.main(['chick', 'palm-tshirt', '0', '0', '10', '10'])
"""], cwd=tools, check=True, capture_output=True)
            self.assertEqual(before, snapshot())
            archive = root / '.check/v2-pilot/av/pose/v2'
            pilot = json.loads((archive / 'manifest.json').read_text())
            self.assertEqual(len(pilot['poses']), 2)
            for pose in pilot['poses']:
                self.assertEqual(set(pose['garments']), {'clothes_tshirt', 'clothes_hoodie'})
                for layer in pose['garments'].values():
                    for key in ('body', 'front', 'skinMask', 'clothMask', 'pet', 'detail'):
                        name = Path(layer[key]).name
                        expected = b'pet-cli' if name in {'palm-tshirt-pet.webp', 'palm-tshirt-detail.webp'} else b'pilot'
                        self.assertEqual((archive / name).read_bytes(), expected)
            blocked = subprocess.run(
                [sys.executable, '-B', 'v2_hayvan.py', 'chick', '../disari', '0', '0', '10', '10'],
                cwd=tools, capture_output=True, text=True,
            )
            self.assertEqual(blocked.returncode, 2)
            self.assertIn('klasör içermemeli', blocked.stderr)

            args = [sys.executable, '-B', 'v2_kiyafet/uyarla.py']
            for selection in [
                ['palm', 'raincoat', 'plaid_shirt', 'pajama', 'vest', 'blazer', 'chef', 'denim_jacket', 'doctor'],
                ['football'],
            ]:
                result = subprocess.run([*args, *selection], cwd=tools, check=True, text=True, capture_output=True)
                expected = 8 if selection[0] == 'palm' else 2
                self.assertEqual(result.stdout.count('ayrı çizim korundu'), expected)
            self.assertEqual(before, snapshot())
            self.assertTrue({'companions', 'encounters'}.issubset(manifest))
            self.assertTrue(all(len(pose['garments']) >= 25 for pose in manifest['poses']))


if __name__ == '__main__':
    unittest.main()
