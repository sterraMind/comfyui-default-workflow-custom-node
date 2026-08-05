"""
ComfyUI Custom Node: Default Workflow Manager

Provides a backend API to discover and load workflow files from the user's
workflows directory. The frontend extension calls this API to auto-load
a default workflow on startup.

Installation:
  1. Copy this directory to ComfyUI/custom_nodes/comfyui-default-workflow/
  2. Restart ComfyUI

API Endpoints:
  GET /default-workflow/list    List all workflow files
  GET /default-workflow/load    Load a workflow (auto-detect if no name param)

Settings (via ComfyUI Settings panel):
  Comfy.DefaultWorkflow.Enabled    Boolean toggle
  Comfy.DefaultWorkflow.Filename   Optional override filename
"""

import os
import json
import logging
from aiohttp import web
from server import PromptServer

WEB_DIRECTORY = "./web"
NODE_CLASS_MAPPINGS = {}

logger = logging.getLogger("comfyui-default-workflow")


def _get_workflows_dir():
    """Locate the user/default/workflows/ directory."""
    base = os.path.dirname(os.path.dirname(os.path.dirname(__file__)))
    return os.path.join(base, "user", "default", "workflows")


def _discover_workflows():
    """Return sorted list of .json workflow files."""
    wf_dir = _get_workflows_dir()
    if not os.path.exists(wf_dir):
        return []
    return sorted([f for f in os.listdir(wf_dir) if f.endswith(".json")])


@PromptServer.instance.routes.get("/default-workflow/list")
async def list_workflows(request):
    return web.json_response(_discover_workflows())


@PromptServer.instance.routes.get("/default-workflow/load")
async def load_workflow(request):
    name = request.rel_url.query.get("name", "")

    # Auto-detect: use first workflow if no name specified
    if not name:
        files = _discover_workflows()
        if not files:
            return web.json_response({"error": "No workflow files found"}, status=404)
        name = files[0]

    # Prevent path traversal
    if ".." in name or "/" in name or "\\" in name:
        return web.json_response({"error": "Invalid filename"}, status=400)

    wf_path = os.path.join(_get_workflows_dir(), name)
    if not os.path.exists(wf_path):
        return web.json_response({"error": f"Workflow not found: {name}"}, status=404)

    try:
        with open(wf_path, encoding="utf-8") as f:
            workflow = json.load(f)
        return web.json_response(workflow)
    except (json.JSONDecodeError, IOError) as e:
        return web.json_response({"error": str(e)}, status=500)


logger.info("DefaultWorkflow routes registered.")
