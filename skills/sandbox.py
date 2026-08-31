"""
JARVIS Skills — Isolated Sandbox & Security Validator

Validates generated Python skill code before activation:
1. Static AST Security Scan: Disallows destructive system operations.
2. Isolated Dry-Run Execution: Tests execution with timeout.
"""

import ast
import asyncio
import json
import logging
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Optional

import config

logger = logging.getLogger("jarvis.sandbox")

# Dangerous calls and modules disallowed in generated skills for safety
FORBIDDEN_CALLS = {
    "rmtree",
    "unlink",
    "remove",
    "format",
    "kill",
}

FORBIDDEN_MODULES = {
    "ctypes",
    "_winreg",
    "winreg",
}


class SandboxResult:
    def __init__(self, is_safe: bool, error: Optional[str] = None, output: Optional[str] = None):
        self.is_safe = is_safe
        self.error = error
        self.output = output

    def to_dict(self):
        return {
            "is_safe": self.is_safe,
            "error": self.error,
            "output": self.output,
        }


class SandboxValidator:
    """Validates and executes generated code in a secure sandbox."""

    def __init__(self, timeout_seconds: int = 10):
        self.timeout_seconds = timeout_seconds or config.SANDBOX_TIMEOUT_SECONDS

    def validate_ast(self, code_str: str) -> SandboxResult:
        """Parse AST and ensure no dangerous constructs or imports exist."""
        try:
            tree = ast.parse(code_str)
        except SyntaxError as e:
            return SandboxResult(False, error=f"Syntax error: {e}")

        # Check imports and calls
        for node in ast.walk(tree):
            # Check forbidden imports
            if isinstance(node, ast.Import):
                for alias in node.names:
                    if alias.name in FORBIDDEN_MODULES:
                        return SandboxResult(False, error=f"Security violation: Forbidden module '{alias.name}'")
            elif isinstance(node, ast.ImportFrom):
                if node.module in FORBIDDEN_MODULES:
                    return SandboxResult(False, error=f"Security violation: Forbidden module '{node.module}'")

            # Check forbidden function calls
            elif isinstance(node, ast.Call):
                if isinstance(node.func, ast.Attribute):
                    if node.func.attr in FORBIDDEN_CALLS:
                        return SandboxResult(False, error=f"Security violation: Forbidden call '{node.func.attr}'")

        # Check if execute function exists
        has_execute = any(
            isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)) and n.name == "execute"
            for n in tree.body
        )
        if not has_execute:
            return SandboxResult(False, error="Missing required function: def execute(...)")

        return SandboxResult(True)

    async def dry_run(self, code_str: str, test_args: Optional[dict] = None) -> SandboxResult:
        """Run code in an isolated subprocess with timeout."""
        ast_check = self.validate_ast(code_str)
        if not ast_check.is_safe:
            return ast_check

        # Create temporary runner script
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

        with tempfile.NamedTemporaryFile(suffix=".py", mode="w", encoding="utf-8", delete=False) as tmp:
            tmp_path = tmp.name
            tmp.write(test_script)

        try:
            proc = await asyncio.create_subprocess_exec(
                sys.executable,
                tmp_path,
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
                return SandboxResult(False, error=f"Execution timed out after {self.timeout_seconds}s")

            out_text = stdout.decode("utf-8", errors="ignore")
            err_text = stderr.decode("utf-8", errors="ignore")

            if proc.returncode == 0 and "__SUCCESS__" in out_text:
                clean_output = out_text.replace("__SUCCESS__", "").strip()
                return SandboxResult(True, output=clean_output)
            else:
                return SandboxResult(False, error=err_text or "Execution failed without exception info")

        except Exception as e:
            return SandboxResult(False, error=f"Sandbox execution error: {e}")
        finally:
            Path(tmp_path).unlink(missing_ok=True)
