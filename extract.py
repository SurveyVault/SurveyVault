import os
import re

ROOT_DIR = "."   # change if needed
OUTPUT_FILE = "plain.txt"

# File extensions to process

VALID_EXTENSIONS = (
".js", ".jsx", ".ts", ".tsx",
".py", ".json", ".css", ".html"
)

def remove_comments(code, file_ext):
    """Remove comments based on file type"""
    # Remove JS/TS/Java/C style comments
    code = re.sub(r'//.*', '', code)  # single-line
    code = re.sub(r'/\*[\s\S]*?\*/', '', code)  # multi-line

    # Remove Python comments
    if file_ext == ".py":
        code = re.sub(r'#.*', '', code)

    return code

def is_valid_file(filename):
    return filename.endswith(VALID_EXTENSIONS)

def process_file(filepath):
    try:
        with open(filepath, "r", encoding="utf-8") as f:
            content = f.read()

        ext = os.path.splitext(filepath)[1]

        cleaned = remove_comments(content, ext)
        cleaned = cleaned.strip()

        if not cleaned:
            return "NULL"

        return cleaned

    except Exception:
        return "NULL"

def main():
    with open(OUTPUT_FILE, "w", encoding="utf-8") as out:

        for root, dirs, files in os.walk(ROOT_DIR):
            # skip node_modules and build folders
            dirs[:] = [d for d in dirs if d not in ("node_modules", ".git", "dist", "build")]

            for file in files:
                if is_valid_file(file):
                    full_path = os.path.join(root, file)

                    result = process_file(full_path)

                    out.write(f"\n===== {full_path} =====\n")
                    out.write(result + "\n")

    print(f"✅ Extracted code saved to {OUTPUT_FILE}")

if __name__ == "__main__":
    main()