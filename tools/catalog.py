import argparse
import json
import subprocess
import sys
from pathlib import Path

from catalog_pipeline.compiler import compile_catalog, import_mapping
from catalog_pipeline.jobs import (FINDER_MODEL, MAPPER_MODEL, discover, map_job, prepare_job,
                                   read_json, write_json)
from catalog_pipeline.repository import (atomic_write, build, catalog_lock, concepts_for, job_directory,
                                         publish, read_editions, remove)

ROOT = Path(__file__).resolve().parents[1]


def summary(data):
    print(f"{len(data['documents'])} editions · {len(data['provisions'])} mapped passages · "
          f"{sum(len(record['tags']) for record in data['provisions'])} tag assignments")


def validate_mapping(root, job, mapping):
    edition = import_mapping(job.name, read_json(job / "source.json"), read_json(job / "layout.json"), mapping)
    compile_catalog(concepts_for(root), {**read_editions(root), job.name: edition})


def map_and_save(root, job, model, feedback=""):
    for _ in range(2):
        mapping = map_job(root, job, model, concepts_for(root), feedback)
        try:
            validate_mapping(root, job, mapping)
        except (ValueError, KeyError, TypeError) as error:
            feedback = str(error)
        else:
            path = job / "mapping.json"
            atomic_write(path, json.dumps(mapping, ensure_ascii=False, indent=2) + "\n")
            return path
    raise ValueError(f"Mapper needs review: {feedback}")


def parser():
    command = argparse.ArgumentParser(description="Prepare, map, publish and remove maritime sources.")
    command.add_argument("--root", type=Path, default=ROOT, help="Use another catalog workspace")
    actions = command.add_subparsers(dest="action", required=True)
    build_args = actions.add_parser("build", help="Generate the static catalog from the edition records")
    build_args.add_argument("--check", action="store_true", help="Verify generated files without updating them")
    prepare_args = actions.add_parser("prepare", help="Download and extract a finder result")
    prepare_args.add_argument("candidate", type=Path)
    prepare_args.add_argument("--pdf", type=Path, help="Use an already downloaded original for one candidate")
    prepare_args.add_argument("--host", default="www.sdir.no")
    find_args = actions.add_parser("find", help="Run the finder and save structured candidates")
    find_args.add_argument("topic")
    find_args.add_argument("--output", type=Path, required=True)
    batch_args = actions.add_parser("run", help="Discover, extract and map sources into staging")
    batch_args.add_argument("topic")
    batch_args.add_argument("--publish", action="store_true", help="Publish each successfully validated mapping")
    batch_args.add_argument("--mapper", default=MAPPER_MODEL)
    for args in (find_args, batch_args):
        args.add_argument("--count", type=int, default=1)
        args.add_argument("--host", default="www.sdir.no")
        args.add_argument("--finder", default=FINDER_MODEL)
    map_args = actions.add_parser("map", help="Send an extracted source to the mapper")
    map_args.add_argument("key")
    map_args.add_argument("--mapper", default=MAPPER_MODEL)
    actions.add_parser("publish", help="Validate and publish a staged mapping").add_argument("key")
    actions.add_parser("remove", help="Move an edition out of the site and rebuild the catalog").add_argument("key")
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
        for source in sources:
            print(prepare_job(root, source, args.host, args.pdf))
    elif args.action == "map":
        job = job_directory(root, args.key)
        print(map_and_save(root, job, args.mapper))
    elif args.action == "publish":
        summary(publish(root, args.key))
    elif args.action == "remove":
        print(remove(root, args.key))
    else:
        if args.count < 1:
            raise ValueError("Source count must be positive")
        known = [edition["document"] for edition in read_editions(root).values()]
        data = discover(root, args.topic, args.host, args.count, args.finder, [doc["id"] for doc in known])
        if args.action == "find":
            args.output.parent.mkdir(parents=True, exist_ok=True)
            write_json(args.output, data)
            print(args.output)
            return
        failed = False
        urls = {doc["publisher"] for doc in known}
        hashes = {doc["sha256"] for doc in known}
        for source in data["sources"]:
            try:
                if source["publisher"] in urls:
                    raise ValueError("This PDF URL is already in the catalog")
                job = prepare_job(root, source, args.host)
                digest = read_json(job / "source.json")["sha256"]
                if digest in hashes:
                    raise ValueError("These PDF bytes are already in the catalog")
                urls.add(source["publisher"])
                hashes.add(digest)
                mapping = job / "mapping.json"
                if mapping.is_file():
                    try:
                        validate_mapping(root, job, read_json(mapping))
                    except (ValueError, KeyError, TypeError) as error:
                        mapping = map_and_save(root, job, args.mapper, str(error))
                else:
                    mapping = map_and_save(root, job, args.mapper)
                print(mapping)
                if args.publish:
                    summary(publish(root, job.name))
            except (ValueError, OSError, KeyError, subprocess.SubprocessError) as error:
                failed = True
                print(f"{source['id']}: {error}", file=sys.stderr)
        return int(failed)


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
        sys.exit(main())
    except (ValueError, OSError, KeyError, TypeError, subprocess.SubprocessError) as error:
        print(error, file=sys.stderr)
        sys.exit(1)
