/**
 * Default Workflow Extension — calls the Custom Node backend API.
 *
 * Installation: copy custom_nodes/comfyui-default-workflow/ to ComfyUI,
 * then restart ComfyUI. The JS is auto-loaded via WEB_DIRECTORY.
 */

import { app } from "../../scripts/app.js";

const CONFIG = {
    STORAGE_KEY: "Comfy.DefaultWorkflow.Loaded",
};

app.registerExtension({
    name: "Comfy.DefaultWorkflow",

    settings: [
        {
            id: "Comfy.DefaultWorkflow.Enabled",
            name: "Auto-load default workflow",
            type: "boolean",
            defaultValue: true,
        },
        {
            id: "Comfy.DefaultWorkflow.Filename",
            name: "Workflow filename (empty = auto-detect)",
            type: "text",
            defaultValue: "",
        },
    ],

    async setup() {
        console.log("[DefaultWorkflow] initializing...");

        if (localStorage.getItem(CONFIG.STORAGE_KEY)) {
            console.log("[DefaultWorkflow] already loaded this session.");
            return;
        }

        const enabled = app.ui?.settings?.getSettingValue("Comfy.DefaultWorkflow.Enabled");
        if (enabled === false) {
            console.log("[DefaultWorkflow] disabled by setting.");
            return;
        }

        const tryLoad = async (retries = 0) => {
            try {
                const filename = app.ui?.settings?.getSettingValue("Comfy.DefaultWorkflow.Filename") || "";
                const url = filename
                    ? `/default-workflow/load?name=${encodeURIComponent(filename)}`
                    : "/default-workflow/load";

                const resp = await fetch(url);
                if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
                const data = await resp.json();
                if (!data || typeof data !== "object")
                    throw new Error("Invalid workflow data");

                // Determine the display name
                let displayName = filename;
                if (!displayName) {
                    const listResp = await fetch("/default-workflow/list");
                    if (listResp.ok) {
                        const files = await listResp.json();
                        displayName = files[0] || "workflow.json";
                    } else {
                        displayName = "workflow.json";
                    }
                }

                // Use handleFile for correct title display
                const blob = new Blob([JSON.stringify(data)], {type: "application/json"});
                const file = new File([blob], displayName, {type: "application/json"});
                await app.handleFile(file);

                localStorage.setItem(CONFIG.STORAGE_KEY, "true");
                console.log("[DefaultWorkflow] loaded:", displayName);
            } catch (err) {
                console.warn("[DefaultWorkflow] attempt", retries + 1, "failed:", err.message);
                if (retries < 3) {
                    await new Promise((r) => setTimeout(r, 1000));
                    return tryLoad(retries + 1);
                }
                console.error("[DefaultWorkflow] all retries exhausted.");
            }
        };

        setTimeout(() => tryLoad(), 800);
        console.log("[DefaultWorkflow] Extension initialized.");
    },
});
