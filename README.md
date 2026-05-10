# 🔐 Visual Compiler IDE

A completely interactive, browser-based Educational IDE that breaks down and visualizes the entire compiler pipeline. Designed for students and developers to explore how high-level code is translated into machine instructions in real-time.

## ✨ Features

- **End-to-End Pipeline Visualization:** Watch your code progress through 6 distinct compiler phases.
- **Multi-Language Support:** Analyzes syntax for `C`, `C++`, `Python`, and `JavaScript`.
- **Zero Dependencies:** Built entirely with pure HTML, CSS, and vanilla JavaScript. No backend server or build tools required.
- **Dark Glassmorphism UI:** A sleek, modern interface with color-coded syntax and interactive elements.

## 🛠️ The 6 Compilation Phases

1. **Lexical Analysis:** Scans the source code and generates color-coded token chips (Keywords, Identifiers, Operators, etc.).
2. **Syntax Analysis (Parsing):** Constructs an Abstract Syntax Tree (AST) using recursive-descent parsing and renders it as an expandable DOM tree.
3. **Semantic Analysis:** Builds a Symbol Table tracking variable scope, types, and values while checking for declaration errors.
4. **Intermediate Representation:** Generates Three-Address Code (TAC) for expressions, assignments, and control flow.
5. **Code Optimization:** Applies Constant Folding, Dead Code Elimination, and Common Subexpression Elimination to the IR.
6. **Target Assembly:** Translates the optimized IR into pseudo-assembly instructions (x86/MIPS style).

## 🚀 How to Run

Since the project is completely client-side, running it is incredibly simple:

1. Clone the repository:
   ```bash
   git clone https://github.com/shaz-1n/compiler.git
   ```
2. Open the folder and double-click `index.html` to open it in your web browser.
3. Select a language, review the source code, and click the **Compile** button!

## 👥 Contributors
- **Nithin Abraham Shaji**
- **Pratik Kumar Singh**
- **Shazin Uchakavil**
