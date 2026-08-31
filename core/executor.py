"""
JARVIS Core — Sandboxed Code Executor & Security Validator

Executes generated Python code inside an isolated subprocess:
- Enforces strict execution timeout (5-10s)
- Filesystem isolation: executes in an isolated scratch directory
- AST Static Security Scanning: blocks destructive calls and forbidden modules
"""

import ast
import asyncio
import json
import logging
import os
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Optional, Tuple

import config

logger = logging.getLogger("jarvis.executor")

# Permanently forbidden modules
FORBIDDEN_MODULES = {
    "ctypes",
    "_winreg",
    "winreg",
    "pty",
}

# Permanently forbidden destructive calls
FORBIDDEN_CALLS = {
    "rmtree",
    "unlink",
    "remove",
    "format",
    "system",
    "kill",
    "chmod",
}


class SandboxExecutor:
    """Executes candidate code in an isolated subprocess with security checks."""

    def __init__(self, timeout_seconds: int = 10):
        self.timeout_seconds = timeout_seconds or config.SANDBOX_TIMEOUT_SECONDS

    def validate_ast(self, code_str: str) -> Tuple[bool, Optional[str]]:
        """Parse AST and verify code contains no dangerous constructs or imports."""
        try:
            tree = ast.parse(code_str)
        except SyntaxError as e:
            return False, f"Syntax error: {e}"

        for node in ast.walk(tree):
            # Check forbidden imports
            if isinstance(node, ast.Import):
                for alias in node.names:
                    if alias.name in FORBIDDEN_MODULES:
                        return False, f"Security Violation: Forbidden module '{alias.name}'"
            elif isinstance(node, ast.ImportFrom):
                if node.module in FORBIDDEN_MODULES:
                    return False, f"Security Violation: Forbidden module '{node.module}'"

            # Check forbidden function calls
            elif isinstance(node, ast.Call):
                if isinstance(node.func, ast.Attribute):
                    if node.func.attr in FORBIDDEN_CALLS:
                        return False, f"Security Violation: Forbidden function call '{node.func.attr}'"

        # Check if execute function exists
        has_execute = any(
            isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)) and n.name == "execute"
            for n in tree.body
        )
        if not has_execute:
            return False, "Missing required interface: def execute(**kwargs)"

        return True, None

    async def sandbox_test(
        self, code_str: str, test_args: Optional[dict] = None
    ) -> Tuple[bool, str, Optional[str]]:
        """
        Run code in an isolated subprocess working within a temp scratch directory.
        
        Returns:
            (success: bool, output: str, error: str | None)
        """
        is_safe, ast_err = self.validate_ast(code_str)
        if not is_safe:
            return False, "", ast_err

        # Create an isolated scratch folder
        with tempfile.TemporaryDirectory() as scratch_dir:
            test_script_path = Path(scratch_dir) / "test_runner.py"

            test_script = f"""
import sys
import json
import asyncio

{code_str}

async def run_test():
    args = {json.dumps(test_args or {})}
    try:
        if asyncio.iscoroutinefunction(execute):
            result = await execute(**args)
        else:
            result = execute(**args)
        print("__SUCCESS__")
        print(str(result)[:500])
    except Exception as e:
        print("__ERROR__", file=sys.stderr)
        print(str(e), file=sys.stderr)
        sys.exit(1)

if __name__ == '__main__':
    asyncio.run(run_test())
"""
            test_script_path.write_text(test_script, encoding="utf-8")

            try:
                proc = await asyncio.create_subprocess_exec(
                    sys.executable,
                    str(test_script_path),
                    cwd=scratch_dir,  # Isolated working directory
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.PIPE,
                )

                try:
                    stdout, stderr = await asyncio.wait_for(
                        proc.communicate(),
                        timeout=self.timeout_seconds,
                    )
                except asyncio.TimeoutError:
                    proc.kill()
                    return False, "", f"Execution timed out after {self.timeout_seconds} seconds"

                out_text = stdout.decode("utf-8", errors="ignore")
                err_text = stderr.decode("utf-8", errors="ignore")

                if proc.returncode == 0 and "__SUCCESS__" in out_text:
                    clean_output = out_text.replace("__SUCCESS__", "").strip()
                    return True, clean_output, None
                else:
                    return False, "", err_text or "Subprocess execution failed"

            except Exception as e:
                return False, "", f"Sandbox runner error: {e}"
