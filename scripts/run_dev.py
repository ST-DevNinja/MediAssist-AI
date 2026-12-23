"""Local development orchestrator for MediAssist AI. Runs backend and frontend concurrently."""
import subprocess
import sys
import time
from pathlib import Path

# Safe encoding configuration on Windows terminals
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ROOT_DIR = Path(__file__).resolve().parent.parent

def main() -> None:
    print("=" * 60)
    print("  MediAssist AI Development Orchestrator")
    print("  Faiz Memorial Hospital, Islamabad")
    print("=" * 60)

    venv_python = ROOT_DIR / ".venv" / "Scripts" / "python.exe"
    python_exe = str(venv_python) if venv_python.exists() else sys.executable

    backend_cmd = [
        python_exe,
        "-m",
        "uvicorn",
        "app.main:app",
        "--reload",
        "--host",
        "0.0.0.0",
        "--port",
        "8000",
    ]
    frontend_cmd = ["npm.cmd" if sys.platform == "win32" else "npm", "run", "dev", "--", "--host", "0.0.0.0"]

    print("\n[INFO] Launching FastAPI Backend on http://localhost:8000 ...")
    backend_proc = subprocess.Popen(backend_cmd, cwd=str(ROOT_DIR / "backend"))

    time.sleep(1.5)

    print("\n[INFO] Launching Vite Frontend on http://localhost:5173 ...")
    frontend_proc = subprocess.Popen(frontend_cmd, cwd=str(ROOT_DIR / "frontend"))

    print("\n" + "=" * 60)
    print("  [SUCCESS] All MediAssist AI services are LIVE:")
    print("  --> Frontend Web Portal: http://localhost:5173")
    print("  --> Backend API Docs:    http://localhost:8000/docs")
    print("  --> Liveness Health:     http://localhost:8000/health")
    print("  --> Readiness Probe:     http://localhost:8000/ready")
    print("=" * 60)
    print("  Press Ctrl+C to terminate both servers.\n")

    try:
        while True:
            if backend_proc.poll() is not None:
                print(f"[ERROR] Backend exited with code {backend_proc.returncode}")
                break
            if frontend_proc.poll() is not None:
                print(f"[ERROR] Frontend exited with code {frontend_proc.returncode}")
                break
            time.sleep(1)
    except KeyboardInterrupt:
        print("\n[INFO] Stopping dev servers on user signal...")
    finally:
        for proc in [backend_proc, frontend_proc]:
            try:
                proc.terminate()
                proc.wait(timeout=3)
            except Exception:
                try:
                    proc.kill()
                except Exception:
                    pass
        print("[INFO] Terminated gracefully.")

if __name__ == "__main__":
    main()
