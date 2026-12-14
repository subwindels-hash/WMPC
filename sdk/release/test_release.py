import json
from zipfile import ZipFile
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

import release


class Candidates(TestCase):
    def test_all_current_identities_and_changelog(self):
        release.metadata()

    def test_portal_lists_only_expected_artifact_names(self):
        path = release.SDK.parent / 'frontend/src/app/developer/licensing/v1/reference.json'
        portal = json.loads(path.read_text())['release']
        version = release.metadata()
        self.assertEqual(portal['version'], version)
        self.assertEqual(portal['packages'], release.names(version, False))
        self.assertEqual(portal['source'], release.names(version, True)['dotnet'])

    def test_stale_notes_block_build(self):
        with TemporaryDirectory() as root:
            path = Path(root) / 'notes'
            path.write_text('old')
            with patch.object(release, 'NOTES', path):
                with self.assertRaisesRegex(ValueError, 'notes'):
                    release.metadata()
                release.metadata(write=True)
                self.assertIn('Upgrade:', path.read_text())

    def test_only_advancing_candidates(self):
        def entry(version):
            return dict(version=version, changes=['test'], upgrade='migrate')
        first = entry('4.7.0-rc.2')
        for version in ['4.6.0-rc.5', '4.7.0-rc.1', '4.7.0-rc.2', '4.7.0', '4.7.0-rc.03']:
            with self.subTest(version=version), self.assertRaises(ValueError):
                release.catalog(dict(baseline='4.6.0', candidates=[first, entry(version)]))
        version, _ = release.catalog(dict(baseline='4.6.0', candidates=[first, entry('4.7.0-rc.10')]))
        self.assertEqual(version, '4.7.0-rc.10')

    def test_rehearsal_is_not_nuget(self):
        version = release.metadata()
        with TemporaryDirectory() as root:
            folder = Path(root)
            for name in [*release.names(version, True).values(), 'pom.xml', 'CHANGELOG.md']:
                (folder / name).write_bytes(b'test')
            info = release.manifest(folder, version, True)
            self.assertNotIn('dotnet', info['protocolPassed'])
            self.assertFalse(info['publicationAuthorized'])
            with self.assertRaises(ValueError):
                release.manifest(folder, version, False)

            path = folder / 'manifest.json'
            path.write_text(json.dumps(info))
            with self.assertRaisesRegex(ValueError, 'Native packages required'):
                release.verify(folder, version, release.digest(path), require_native=True)

    def test_native_gate_checks_net8_and_package_identity_even_when_pinned(self):
        version = release.metadata()
        with TemporaryDirectory() as root:
            folder = Path(root)
            packages = release.names(version, False)
            for name in [*packages.values(), 'pom.xml', 'CHANGELOG.md']:
                (folder / name).write_bytes(b'test')

            def verify():
                path = folder / 'manifest.json'
                path.write_text(json.dumps(release.manifest(folder, version, False)))
                return release.verify(folder, version, release.digest(path), require_native=True)

            with self.assertRaisesRegex(ValueError, 'Invalid NuGet'):
                verify()
            for framework, identity in [('net7.0', version), ('net8.0', '4.6.0'), ('net8.0', version)]:
                with ZipFile(folder / packages['dotnet'], 'w') as package:
                    package.writestr(f'lib/{framework}/Windels.Wmpc.dll', b'fixture')
                    package.writestr('Windels.Wmpc.nuspec', '<package xmlns="urn:fixture"><metadata>'
                                     f'<id>Windels.Wmpc</id><version>{identity}</version></metadata></package>')
                if framework == 'net8.0' and identity == version:
                    self.assertEqual(verify(), 'native')
                else:
                    with self.assertRaises(ValueError):
                        verify()

    def test_pinned_integrity_and_exact_file_set(self):
        version = release.metadata()
        with TemporaryDirectory() as root:
            folder = Path(root)
            for name in [*release.names(version, False).values(), 'pom.xml', 'CHANGELOG.md']:
                (folder / name).write_bytes(b'test')
            path = folder / 'manifest.json'
            path.write_text(json.dumps(release.manifest(folder, version, False)))
            pin = release.digest(path)
            self.assertEqual(release.verify(folder, version, pin), 'native')
            other = folder / 'extra'
            other.touch()
            with self.assertRaises(ValueError):
                release.verify(folder, version, pin)
            other.unlink()
            target = folder / release.names(version, False)['php']
            target.unlink()
            with self.assertRaises(ValueError):
                release.verify(folder, version, pin)
            target.symlink_to('pom.xml')
            with self.assertRaises(ValueError):
                release.verify(folder, version, pin)
            target.unlink()
            target.write_bytes(b'changed')
            with self.assertRaisesRegex(ValueError, 'Bundle mismatch'):
                release.verify(folder, version, pin)
            path.write_text(json.dumps(release.manifest(folder, version, False)))
            with self.assertRaisesRegex(ValueError, 'digest mismatch'):
                release.verify(folder, version, pin)

    def test_skipped_and_duplicate_suites_do_not_count(self):
        ts = dict(title='runs the TypeScript v1 suite through the actual proof verifier and input schemas',
                  status='passed')
        php = dict(title='verifies shared v1 cases and php installation signatures', status='passed')
        for rows in [[ts], [ts, ts], [ts, dict(php, status='skipped')], [ts, php, php]]:
            with self.assertRaises(ValueError):
                release.check_results(dict(success=True, testResults=[dict(assertionResults=rows)]), ['php'])
