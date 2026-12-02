import os

# Output file name
OUTPUT_FILE = "folder_structure.txt"

# Ignore unnecessary folders
IGNORE = {
    ".git",
    "node_modules",
    "__pycache__",
    ".idea",
    ".vscode",
    "dist",
    "build"
}


def write_tree(path, file, prefix=""):
    items = sorted(
        [item for item in os.listdir(path) if item not in IGNORE]
    )

    for index, item in enumerate(items):
        full_path = os.path.join(path, item)

        connector = "└── " if index == len(items) - 1 else "├── "

        file.write(prefix + connector + item + "\n")

        if os.path.isdir(full_path):
            extension = "    " if index == len(items) - 1 else "│   "
            write_tree(full_path, file, prefix + extension)


if __name__ == "__main__":
    folder_path = input("Enter folder path: ").strip()

    if not os.path.exists(folder_path):
        print("Invalid folder path!")
    else:
        with open(OUTPUT_FILE, "w", encoding="utf-8") as file:
            root_name = os.path.basename(os.path.abspath(folder_path))
            file.write(root_name + "/\n")
            write_tree(folder_path, file)

        print(f"\nFolder structure saved to '{OUTPUT_FILE}'")