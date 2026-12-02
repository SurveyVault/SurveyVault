import os

ROOT_DIR = "."   # current directory

def count_structure(root_path):
    total_files = 0
    total_dirs = 0
    extension_count = {}

    for root, dirs, files in os.walk(root_path):
        # skip unnecessary folders
        dirs[:] = [d for d in dirs if d not in ("node_modules", ".git", "dist", "build")]

        total_dirs += len(dirs)
        total_files += len(files)

        # count file types
        for file in files:
            ext = os.path.splitext(file)[1] or "no_extension"
            extension_count[ext] = extension_count.get(ext, 0) + 1

    return total_files, total_dirs, extension_count

def main():
    files, dirs, ext_count = count_structure(ROOT_DIR)

    print("📊 PROJECT STRUCTURE STATS")
    print("=" * 40)
    print(f"📁 Total Folders : {dirs}")
    print(f"📄 Total Files   : {files}")

    print("\n📂 File Type Breakdown:")
    print("-" * 40)
    for ext, count in sorted(ext_count.items()):
        print(f"{ext:10} : {count}")

if __name__ == "__main__":
    main()