"""Build local SDK candidates. No registry access or publishing commands."""
import argparse
import ast
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import tomllib
from xml.etree import ElementTree as ET
from zipfile import BadZipFile, ZipFile, ZIP_DEFLATED

HERE = Path(__file__).resolve().parent
SDK = HERE.parent
BACKEND = SDK.parent / 'backend'
LIC = SDK / 'licensing'
TSC = BACKEND / 'node_modules/.bin/tsc'
CATALOG = HERE / 'catalog.json'
NOTES = SDK / 'CHANGELOG.md'


def require(condition, message):
    if not condition:
        raise ValueError(message)


def catalog(data):
    def number(version):
        require(re.fullmatch(r'(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}', version), 'Invalid version')
        return tuple(map(int, version.split('.')))

    previous = number(data['baseline']) + (0,)
    lines = ['# WMPC SDK candidates', '', 'Generated from `release/catalog.json`. Not published.', '']
    entries = data['candidates']
    require(entries, 'Missing release candidate')
    for entry in entries:
        version = entry['version']
        base, _, rc = version.partition('-rc.')
        require(re.fullmatch('[1-9][0-9]*', rc), 'Only numbered candidates are allowed')
        current = number(base) + (int(rc),)
        require(current[:3] > number(data['baseline']) and current > previous, 'Version must advance')
        previous = current
        require(entry['changes'] and entry['upgrade'].strip(), 'Missing migration notes')
        lines.extend([f'## {version}', '', *['- ' + text for text in entry['changes']], '',
                      '**Upgrade:** ' + entry['upgrade'], ''])
    return version, '\n'.join(lines)


def metadata(write=False):
    version, notes = catalog(json.loads(CATALOG.read_text()))
    pyversion = version.replace('-rc.', 'rc')
    ts = json.loads((SDK / 'typescript/package.json').read_text())
    php = json.loads((SDK / 'php/composer.json').read_text())
    py = tomllib.loads((SDK / 'python/pyproject.toml').read_text())['project']
    init = ast.parse((SDK / 'python/wmpc/__init__.py').read_text())
    versions = [ast.literal_eval(n.value) for n in init.body if isinstance(n, ast.Assign)
                and any(isinstance(t, ast.Name) and t.id == '__version__' for t in n.targets)]
    pom = ET.parse(SDK / 'java/pom.xml')
    cs = ET.parse(SDK / 'dotnet/WmpcSdk.csproj')
    require(ts['name'] == '@windels/wmpc-sdk' and ts['private'] is True and
            php['name'] == 'windels/wmpc-sdk' and py['name'] == 'wmpc-sdk' and
            pom.findtext('{*}groupId') == 'com.windels' and pom.findtext('{*}artifactId') == 'wmpc-sdk' and
            cs.findtext('.//AssemblyName') == 'Windels.Wmpc', 'Unexpected package identity')
    require(ts['version'] == php['version'] == pom.findtext('{*}version') ==
            cs.findtext('.//Version') == version and versions == [py['version']] == [pyversion],
            'SDK version drift')
    if write:
        NOTES.write_text(notes)
    require(NOTES.read_text() == notes, 'Run release.py notes')
    return version


def names(version, rehearsal):
    return {
        'typescript': f'windels-wmpc-sdk-{version}.tgz',
        'python': f'wmpc_sdk-{version.replace("-rc.", "rc")}-py3-none-any.whl',
        'php': f'windels-wmpc-sdk-{version}.zip',
        'java': f'wmpc-sdk-{version}.jar',
        'dotnet': f'Windels.Wmpc.{version}.' + ('source.zip' if rehearsal else 'nupkg'),
    }


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def manifest(folder, version, rehearsal):
    artifacts = names(version, rehearsal)
    expected = set(artifacts.values()) | {'CHANGELOG.md', 'pom.xml'}
    require({p.name for p in folder.iterdir()} - {'manifest.json'} == expected, 'Unexpected file set')
    for name in expected:
        path = folder / name
        require(path.is_file() and not path.is_symlink() and path.stat().st_size, 'Invalid artifact')
    return {'version': version, 'profile': 'installation-v1', 'publicationAuthorized': False,
            'mode': 'source-rehearsal' if rehearsal else 'native', 'packages': artifacts,
            'protocolPassed': [k for k in artifacts if not rehearsal or k != 'dotnet'],
            'sha256': {name: digest(folder / name) for name in sorted(expected)}}


def check_nuget(path, version):
    # Inspect metadata only; installed consumer tests are still required.
    try:
        with ZipFile(path) as package:
            files = package.namelist()
            nuspec = 'Windels.Wmpc.nuspec'
            dll = 'lib/net8.0/Windels.Wmpc.dll'
            require(len(set(files)) == len(files) and [f for f in files if f.endswith('.nuspec')] == [nuspec]
                    and package.getinfo(nuspec).file_size <= 65536 and dll in files
                    and package.getinfo(dll).file_size > 0, 'Invalid net8.0 package layout')
            metadata = ET.fromstring(package.read(nuspec)).find('{*}metadata')
            require(metadata is not None and metadata.findtext('{*}id') == 'Windels.Wmpc'
                    and metadata.findtext('{*}version') == version, 'NuGet identity mismatch')
    except (BadZipFile, ET.ParseError, RuntimeError) as error:
        raise ValueError('Invalid NuGet metadata') from error


def verify(folder, version, pin, *, require_native=False):
    path = folder / 'manifest.json'
    require(not path.is_symlink() and path.is_file() and digest(path) == pin, 'Manifest digest mismatch')
    data = json.loads(path.read_text())
    require(isinstance(data, dict), 'Invalid manifest')
    require(data == manifest(folder, version, data.get('mode') == 'source-rehearsal'), 'Bundle mismatch')
    if require_native:
        require(data['mode'] == 'native', 'Native packages required; source rehearsal is not NuGet')
        check_nuget(folder / data['packages']['dotnet'], version)
    return data['mode']


def run(cwd, *args, **env):
    subprocess.run(args, cwd=cwd, check=True, timeout=180, env={**os.environ, **env})


def copy(source, target, *patterns):
    for pattern in patterns:
        for path in source.glob(pattern):
            require(path.is_file() and not path.is_symlink(), 'Invalid SDK source')
            dest = target / path.relative_to(source)
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, dest)


def archive(source, path):
    with ZipFile(path, 'w', ZIP_DEFLATED) as z:
        for p in sorted(source.rglob('*')):
            if p.is_file():
                z.write(p, p.relative_to(source))


def java(work, consumer, jar, ecj):
    gson, = (SDK / 'java/target/dependency').glob('*gson*.jar')
    compiler = ['java', '-jar', ecj, '-17'] if ecj else ['javac', '--release', '17']
    compiler.extend(['-encoding', 'UTF-8', '-proc:none'])
    classes = work / 'classes'
    classes.mkdir()
    run(work, *compiler, '-cp', gson, '-d', classes, *(SDK / 'java/src/main/java').rglob('*.java'))
    archive(classes, jar)
    cp = os.pathsep.join(map(str, [jar, gson, consumer]))
    run(work, *compiler, '-cp', cp, '-d', consumer, LIC / 'JavaRunner.java',
        SDK / 'java/examples/InstallationExample.java')
    return cp


def dotnet(work, consumer, package, version, rehearsal):
    project = work / 'dotnet'
    copy(SDK / 'dotnet', project, 'WmpcSdk.csproj', 'src/*.cs', 'README.md')
    if rehearsal:
        archive(project, package)
        return
    # No feeds or global NuGet cache. Restore only from the candidate directory.
    config = work / 'NuGet.Config'
    config.write_text('<configuration><packageSources><clear/></packageSources></configuration>')
    env = {'NUGET_PACKAGES': str(work / 'cache'), 'DOTNET_CLI_TELEMETRY_OPTOUT': '1'}
    run(project, 'dotnet', 'restore', '--configfile', config, **env)
    run(project, 'dotnet', 'pack', '--no-restore', '-c', 'Release', '-o', package.parent, **env)
    runner = work / 'runner'
    copy(LIC / 'dotnet', runner, '*.cs')
    copy(SDK / 'dotnet/examples', runner, 'InstallationExample.cs')
    (runner / 'Runner.csproj').write_text(f'''<Project Sdk="Microsoft.NET.Sdk">
      <PropertyGroup><TargetFramework>net8.0</TargetFramework><OutputType>Exe</OutputType>
      <Nullable>enable</Nullable></PropertyGroup>
      <ItemGroup><PackageReference Include="Windels.Wmpc" Version="[{version}]" /></ItemGroup>
    </Project>''')
    run(runner, 'dotnet', 'restore', '--configfile', config, '--source', package.parent, **env)
    run(runner, 'dotnet', 'build', '--no-restore', '-c', 'Release', '-o', consumer / 'runner', **env)


def check_results(results, languages):
    expected = {'runs the TypeScript v1 suite through the actual proof verifier and input schemas'}
    expected.update(f'verifies shared v1 cases and {lang} installation signatures' for lang in languages)
    passed = [test['title'] for suite in results['testResults'] for test in suite['assertionResults']
              if test['status'] == 'passed']
    require(results['success'] is True and len(passed) == len(expected) and set(passed) == expected,
            'Incomplete installed-package protocol results')


def build(work, out, version, rehearsal, ecj):
    run(BACKEND, 'node', 'scripts/generate-sdk.mjs', '--check')
    require('PYTHONOPTIMIZE' not in os.environ, 'Python assertions must be enabled')
    consumer = work / 'consumer'
    consumer.mkdir()
    files = {lang: out / name for lang, name in names(version, rehearsal).items()}
    copy(SDK, out, 'CHANGELOG.md')
    copy(SDK / 'java', out, 'pom.xml')

    ts = work / 'typescript'
    copy(SDK / 'typescript', ts, 'package.json', 'README.md', 'src/*.ts', 'tsconfig*.json')
    run(ts, TSC, '-p', 'tsconfig.build.json')
    run(ts, 'npm', 'pack', '--offline', '--ignore-scripts', '--silent', '--pack-destination', out)
    (consumer / 'package.json').write_text('{"private":true,"type":"module"}')
    run(consumer, 'npm', 'install', '--offline', '--ignore-scripts', '--no-audit', '--no-fund', files['typescript'])
    (consumer / 'consumer.mjs').write_text("export { InstallationClient } from '@windels/wmpc-sdk';\n")
    (consumer / 'import.mts').write_text("import { InstallationClient, Wmpc } from '@windels/wmpc-sdk';\n"
                                        "export const clients = [InstallationClient, Wmpc];\n")
    run(consumer, TSC, '--noEmit', '--strict', '--target', 'ES2022', '--module', 'NodeNext', 'import.mts')
    run(consumer, 'node', 'consumer.mjs')

    py = work / 'python'
    copy(SDK / 'python', py, 'pyproject.toml', 'README.md', 'wmpc/*.py')
    run(py, sys.executable, '-m', 'pip', 'wheel', '--no-index', '--no-deps', '--no-build-isolation', '-w', out, '.')
    run(consumer, sys.executable, '-m', 'pip', 'install', '--no-index', '--no-deps', '--target', 'python', files['python'])
    copy(LIC, consumer / 'licensing', 'python_runner.py')
    copy(SDK / 'python', consumer / 'python', 'examples/installation.py')

    php = work / 'php'
    copy(SDK / 'php', php, 'composer.json', 'README.md', 'src/*.php')
    archive(php, files['php'])
    with ZipFile(files['php']) as z:
        z.extractall(consumer / 'php')
    copy(SDK / 'php', consumer / 'php', 'tests/installation.php', 'examples/wordpress.php')
    for src in (consumer / 'php/src').glob('*.php'):
        run(consumer, 'php', '-l', src)

    run(consumer / 'php', 'php', HERE / 'php-consumer.php')
    cp = java(work, consumer, files['java'], ecj)
    dotnet(work, consumer, files['dotnet'], version, rehearsal)
    languages = 'php,python,java' if rehearsal else 'php,python,java,dotnet'
    results = work / 'protocol.json'
    run(BACKEND, 'node', 'node_modules/vitest/vitest.mjs', 'run', 'tests/installationSdk.test.ts',
        '--reporter=json', f'--outputFile={results}',
        PYTHONPATH='', WMPC_SDK_CONSUMER=str(consumer), WMPC_JAVA_CLASSPATH=cp, WMPC_SDK_LANGUAGES=languages)
    check_results(json.loads(results.read_text()), languages.split(','))
    path = out / 'manifest.json'
    path.write_text(json.dumps(manifest(out, version, rehearsal), indent=2) + '\n')
    pin = digest(path)
    verify(out, version, pin, require_native=not rehearsal)
    return pin


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='action', required=True)
    commands.add_parser('check')
    commands.add_parser('notes')
    package = commands.add_parser('build')
    package.add_argument('directory', type=Path)
    package.add_argument('--source-dotnet', action='store_true', help='Rehearsal only: source ZIP instead of NuGet')
    package.add_argument('--ecj', type=Path, help='Optional Eclipse Java compiler JAR')
    check = commands.add_parser('verify')
    check.add_argument('--require-native', action='store_true', help='Reject source rehearsals and check NuGet identity')
    check.add_argument('directory', type=Path)
    check.add_argument('sha256', help='Trusted SHA-256 of manifest.json')
    args = parser.parse_args()
    version = metadata(args.action == 'notes')
    if args.action == 'verify':
        print('Verified:', verify(args.directory, version, args.sha256, require_native=args.require_native))
    elif args.action == 'build':
        target = args.directory.absolute()
        require(not target.exists() and not target.is_symlink(), 'Choose a new output directory')
        with tempfile.TemporaryDirectory(dir=target.parent) as tmp:
            work = Path(tmp)
            out = work / 'bundle'
            out.mkdir()
            pin = build(work, out, version, args.source_dotnet, args.ecj.resolve() if args.ecj else None)
            out.rename(target)
        print('Source rehearsal only' if args.source_dotnet else 'Native packages tested locally')
        print('manifest.json SHA-256:', pin)
    else:
        print('Candidate metadata aligned:', version)


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        sys.exit(str(error))
