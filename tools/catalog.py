import argparse
import subprocess
import sys
from pathlib import Path

from catalog_pipeline.harvest import harvest_cellar
from catalog_pipeline.finder import find_new_sources
from catalog_pipeline.identity import SourceIndex
from catalog_pipeline.inventory import write_inventory
from catalog_pipeline.jobs import FINDER_MODEL, prepare_job, read_json, write_json
from catalog_pipeline.repository import build, catalog_lock, publish, publish_many, read_editions, read_staged_editions, remove

ROOT = Path(__file__).resolve().parents[1]


def summary(data):
    print(f"{len(data['documents'])} source editions")


def parser():
    command = argparse.ArgumentParser(description="Find, prepare, publish and remove maritime sources.")
    command.add_argument("--root", type=Path, default=ROOT, help="Use another catalog workspace")
    actions = command.add_subparsers(dest="action", required=True)
    build_args = actions.add_parser("build", help="Generate the static catalog from the edition records")
    build_args.add_argument("--check", action="store_true", help="Verify generated files without updating them")
    prepare_args = actions.add_parser("prepare", help="Stage and validate a finder result")
    prepare_args.add_argument("candidate", type=Path)
    prepare_args.add_argument("--pdf", type=Path, help="Use an already downloaded original for one candidate")
    prepare_args.add_argument("--host", default="www.sdir.no")
    find_args = actions.add_parser("find", help="Run the finder and save structured candidates")
    find_args.add_argument("topic")
    find_args.add_argument("--output", type=Path, required=True)
    batch_args = actions.add_parser("run", help="Discover and prepare sources for the Library")
    batch_args.add_argument("topic")
    batch_args.add_argument("--publish", action="store_true", help="Publish successfully prepared sources as a batch")
    for args in (find_args, batch_args):
        args.add_argument("--count", type=int, default=1)
        args.add_argument("--host", default="www.sdir.no")
        args.add_argument("--finder", default=FINDER_MODEL)
        args.add_argument("--jurisdiction", help="Two-letter jurisdiction to search")
    actions.add_parser("publish", help="Validate and publish a staged source").add_argument("key")
    actions.add_parser("remove", help="Move an edition out of the site and rebuild the catalog").add_argument("key")
    harvest_args = actions.add_parser("harvest", help="Import official maritime PDF batches from the EU Cellar feed")
    harvest_args.add_argument("--target", type=int, default=1000, help="Target total source editions in the Library")
    harvest_args.add_argument("--workers", type=int, default=6, choices=range(1, 9), metavar="1-8")
    harvest_args.add_argument("--refresh", action="store_true", help="Refresh the official metadata snapshot")
    harvest_args.add_argument("--retry-failed", action="store_true", help="Retry candidates skipped on earlier runs")
    inventory_args = actions.add_parser("inventory", help="Write jurisdiction CSVs and coverage totals")
    inventory_args.add_argument("--candidates", type=Path, help="Include an additional finder result")
    return command


def main():
    args = parser().parse_args()
    root = args.root.resolve()
    if args.action == "build":
        with catalog_lock(root):
            summary(build(root, check=args.check))
    elif args.action == "prepare":
        data = read_json(args.candidate)
        sources = data.get("sources", [data])
        if args.pdf and len(sources) != 1:
            raise ValueError("--pdf is available for one source at a time")
        index = SourceIndex(read_editions(root))
        for source in sources:
            if reason := index.duplicate(source):
                print(f"Skipped {source['id']}: duplicate {reason}.")
                continue
            job = prepare_job(root, source, args.host, args.pdf)
            doc = read_json(job / "source.json")
            if reason := index.duplicate(doc):
                print(f"Skipped {source['id']}: duplicate {reason}.")
                continue
            index.add(doc, job.name)
            print(job)
        print(write_inventory(root, sources))
    elif args.action == "publish":
        summary(publish(root, args.key))
        print(write_inventory(root))
    elif args.action == "remove":
        print(remove(root, args.key))
        print(write_inventory(root))
    elif args.action == "inventory":
        print(write_inventory(root, read_json(args.candidates)["sources"] if args.candidates else ()))
    elif args.action == "harvest":
        if args.target < 1:
            raise ValueError("Source target must be positive")
        with catalog_lock(root, "cellar"):
            published = harvest_cellar(root, args.target, args.workers, refresh=args.refresh, retry_failed=args.retry_failed)
            print(write_inventory(root))
        return int(published < args.target)
    else:
        if args.count < 1:
            raise ValueError("Source count must be positive")
        editions = read_editions(root)
        jurisdiction = args.jurisdiction.upper() if args.jurisdiction else ("NO" if args.host == "www.sdir.no" else None)
        known = {**read_staged_editions(root), **editions}
        sources = find_new_sources(known, args.topic, args.host, args.count, args.finder, jurisdiction)
        failed = len(sources) < args.count
        if failed:
            print(f"Found {len(sources)} of {args.count} requested new sources in the bounded search.", file=sys.stderr)
        if args.action == "find":
            args.output.parent.mkdir(parents=True, exist_ok=True)
            write_json(args.output, {"sources": sources})
            print(args.output)
            print(write_inventory(root, sources))
            return int(failed)
        index = SourceIndex(editions)
        keys = []
        for source in sources:
            try:
                job = prepare_job(root, source, args.host)
                doc = read_json(job / "source.json")
                if reason := index.duplicate(doc):
                    raise ValueError(f"Duplicate {reason}")
                index.add(doc, job.name)
                keys.append(job.name)
                print(job)
            except (ValueError, OSError, KeyError, subprocess.SubprocessError) as error:
                failed = True
                print(f"{source['id']}: {error}", file=sys.stderr)
        if args.publish and keys:
            summary(publish_many(root, keys))
        print(write_inventory(root, sources))
        return int(failed)


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
        sys.exit(main())
    except (ValueError, OSError, KeyError, TypeError, subprocess.SubprocessError) as error:
        print(error, file=sys.stderr)
        sys.exit(1)
