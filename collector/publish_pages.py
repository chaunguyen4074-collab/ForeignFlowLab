"""Package the public snapshot and research for a Cloudflare Pages deployment."""
import argparse
import gzip
import hashlib
import json
import os
import re
import shutil
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

from dotenv import dotenv_values

from collector.session_lock import session_lock

ROOT = Path(__file__).resolve().parents[1]
SETTINGS = ROOT / '.env.pages'
MAX_FILE_BYTES = 25 * 1024 * 1024
MAX_FILES = 20_000
SHA = re.compile(r'[a-f0-9]{64}')
GENERATION = re.compile(r'research-[a-z0-9_]+-published')
ARTIFACT = re.compile(r'[a-f0-9]{24}\.json')


def read_manifest(path):
    manifest = json.loads(path.read_bytes())
    sha = manifest['snapshot_sha256']
    generation = manifest['generation']
    if (manifest['schema_version'] != 1 or not SHA.fullmatch(sha)
            or not GENERATION.fullmatch(generation) or manifest['benchmarks'] != 'benchmarks.json'):
        raise ValueError(f'Unsupported manifest: {path.name}')
    artifacts = {'benchmarks.json'}
    for directory in ('stocks', 'groups'):
        for value in manifest[directory].values():
            prefix, _, filename = value.partition('/')
            if prefix != directory or not ARTIFACT.fullmatch(filename):
                raise ValueError(f'Invalid research path in {path.name}')
            artifacts.add(value)
    root = path.parent.resolve() / generation
    if root.resolve() != root:
        raise ValueError(f'Invalid research directory: {generation}')
    files = [(root / name, f'{generation}/{name}') for name in sorted(artifacts)]
    for file, _ in files:
        if not file.is_file() or not file.resolve().is_relative_to(root):
            raise ValueError(f'Missing research artifact: {file.name}')
    return sha, files


def copy_research(manifest, sha, files, target):
    shutil.copyfile(manifest, target / f'manifest-{sha}.json')
    for source, name in files:
        destination = target / name
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, destination)


def package(dist, target):
    if target.exists() and any(target.iterdir()):
        raise ValueError('Pages output directory must be empty')
    manifest = dist / 'research/manifest.json'
    manifest_bytes = manifest.read_bytes()
    sha, files = read_manifest(manifest)
    research = target / 'research'
    research.mkdir(parents=True)
    digest = hashlib.sha256()
    with (dist / 'data.json').open('rb') as source, (target / 'data.json.gz').open('wb') as destination:
        with gzip.GzipFile(filename='', fileobj=destination, mode='wb', compresslevel=6, mtime=0) as writer:
            while chunk := source.read(1024 * 1024):
                digest.update(chunk)
                writer.write(chunk)
    if digest.hexdigest() != sha or manifest.read_bytes() != manifest_bytes:
        raise ValueError('Snapshot and research manifest changed or do not match')
    copy_research(manifest, sha, files, research)
    (research / 'manifest.json').write_bytes(manifest_bytes)

    previous = sorted(manifest.parent.glob('manifest-*.json'), key=lambda path: path.stat().st_mtime, reverse=True)
    retained = 0
    for candidate in previous:
        if candidate.name == f'manifest-{sha}.json':
            continue
        try:
            old_sha, old_files = read_manifest(candidate)
            if candidate.name != f'manifest-{old_sha}.json':
                continue
        except (OSError, ValueError, KeyError, TypeError, AttributeError):
            continue
        copy_research(candidate, old_sha, old_files, research)
        retained += 1
        if retained == 2:
            break

    (target / 'api').mkdir()
    (target / 'api/live.json').write_text(json.dumps({
        'state': 'disabled', 'typical_trading_hours': None, 'last_event_at': None,
        'rows': [], 'trades': [], 'book': None,
    }), encoding='utf-8')
    (target / '404.html').write_text('<!doctype html><title>404</title>', encoding='utf-8')
    (target / '_headers').write_text(
        '/*\n  X-Content-Type-Options: nosniff\n'
        '/data.json.gz\n  Content-Type: application/gzip\n'
        '  Content-Disposition: attachment; filename="data.json.gz"\n'
        '/api/live.json\n  Cache-Control: no-store\n',
        encoding='utf-8',
    )
    output = [path for path in target.rglob('*') if path.is_file()]
    if len(output) > MAX_FILES:
        raise ValueError('Pages Free file-count limit exceeded')
    for path in output:
        if path.stat().st_size > MAX_FILE_BYTES:
            raise ValueError(f'Pages Free file-size limit exceeded: {path.name}')
    return sha, len(output)


def deploy():
    settings = dotenv_values(SETTINGS)
    project = settings['FFL_PAGES_PROJECT']
    if not re.fullmatch(r'[a-z0-9][a-z0-9-]*', project):
        raise ValueError('Invalid Cloudflare Pages project name')
    node = Path(settings['FFL_PAGES_NODE'])
    wrangler = Path(settings['FFL_PAGES_WRANGLER'])
    if not all(path.is_absolute() and path.is_file() for path in (node, wrangler)):
        raise ValueError('Set absolute paths to the Node and Wrangler executables')
    env = {**os.environ, 'WRANGLER_SEND_METRICS': 'false'}
    for key in ('CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID'):
        if settings.get(key):
            env[key] = settings[key]
    with TemporaryDirectory(prefix='foreignflowlab-pages-') as temporary:
        env['GIT_CEILING_DIRECTORIES'] = str(Path(temporary).parent)
        staging = Path(temporary) / 'assets'
        sha, count = package(ROOT / 'dist', staging)
        stamp = ROOT / 'collector/pages-status.json'
        try:
            previous = json.loads(stamp.read_bytes())
        except (OSError, ValueError):
            previous = {}
        if previous == {'project': project, 'sha256': sha}:
            print('Cloudflare Pages: snapshot already published', flush=True)
            return
        print(f'Cloudflare Pages: deploying {count} files for {sha}', flush=True)
        subprocess.run([str(node), str(wrangler), 'pages', 'deploy', str(staging),
                        '--project-name', project, '--branch', 'main'],
                       cwd=temporary, env=env, check=True, timeout=1800)
        temporary_stamp = stamp.with_suffix('.tmp')
        temporary_stamp.write_text(json.dumps({'project': project, 'sha256': sha}), encoding='utf-8')
        temporary_stamp.replace(stamp)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--package', type=Path)
    mode.add_argument('--deploy', action='store_true')
    parser.add_argument('--daily-lock-held', action='store_true', help=argparse.SUPPRESS)
    args = parser.parse_args()
    if args.package is not None:
        sha, count = package(ROOT / 'dist', args.package)
        print(f'Pages package: {count} files, snapshot SHA-256 {sha}')
    elif args.daily_lock_held:
        deploy()
    else:
        with session_lock(ROOT / 'collector/daily-update.lock'):
            deploy()


if __name__ == '__main__':
    main()
