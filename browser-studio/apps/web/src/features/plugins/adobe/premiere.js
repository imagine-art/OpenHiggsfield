/*************************************************************************
 * ADOBE CONFIDENTIAL
 * ___________________
 *
 * Copyright 2024 Adobe
 * All Rights Reserved.
 *
 * NOTICE: Adobe permits you to use, modify, and distribute this file in
 * accordance with the terms of the Adobe license agreement accompanying
 * it. If you have received this file from a source other than Adobe,
 * then your use, modification, or distribution of it requires the prior
 * written permission of Adobe.
 **************************************************************************/
// Adapted from AdobeDocs/uxp-premiere-pro-samples, sample-panels/premiere-api
// 2d05616144d688696c92302c0745e17409b60564, import.ts, sequence.ts, export.ts.
// Changes: run as a standalone panel, match the chosen file by path,
// create a separate sequence and export a PNG at the sequence dimensions.
const ppro = require("premierepro");
const { entrypoints, storage } = require("uxp");
const fs = storage.localFileSystem;
const statusText = document.getElementById("status");
const saveButton = document.getElementById("save");
const addButton = document.getElementById("add");

async function saveFrame(project) {
    const sequence = await project.getActiveSequence();
    if (!sequence) throw new Error("Open a sequence and move the playhead to a frame.");
    const time = await sequence.getPlayerPosition();
    const size = await sequence.getFrameSize();
    const folder = await fs.getFolder();
    if (!folder) return;
    const name = "Studio-frame-" + Date.now() + ".png";
    const saved = await ppro.Exporter.exportSequenceFrame(
        sequence, time, name, folder.nativePath, size.width, size.height
    );
    if (!saved) throw new Error("Could not export this frame. Check folder access and try again.");
    return "Open " + name + " in Studio.";
}

async function findClip(root, file) {
    // Premiere can display the clip without its extension or under a new name.
    // Match the path so exports called artwork.png from different folders stay distinct.
    const path = file.nativePath.replace(/\\/g, "/");
    for (const item of await root.getItems()) {
        try {
            const clip = ppro.ClipProjectItem.cast(item);
            if (clip && (await clip.getMediaFilePath()).replace(/\\/g, "/") === path) return clip;
        } catch {
            // Bins and sequences do not have a media file.
        }
    }
}

async function addSequence(project) {
    const file = await fs.getFileForOpening({ types: ["png", "mp4"] });
    if (!file) return;
    const root = await project.getRootItem();
    let clip = await findClip(root, file);
    if (!clip) {
        const imported = await project.importFiles([file.nativePath], true, null, false);
        if (!imported) throw new Error("Could not import this file. Check that Premiere can open it.");
        clip = await findClip(root, file);
    }
    if (!clip) throw new Error("Imported the file. Drag it from the Project panel to New Item to make a sequence.");
    const name = "Studio " + file.name + " " + Date.now();
    const sequence = await project.createSequenceFromMedia(name, [clip]);
    if (!sequence) throw new Error("Drag the imported clip to New Item to create a sequence.");
    if (!await project.openSequence(sequence)) return "Open " + name + " in the Project panel.";
    return "Opened " + name + ". Keep the source file in this folder.";
}

async function run(action) {
    if (saveButton.disabled || addButton.disabled) return;
    saveButton.disabled = addButton.disabled = true;
    statusText.textContent = "";
    try {
        const project = await ppro.Project.getActiveProject();
        if (!project) throw new Error("Open a Premiere project first.");
        statusText.textContent = (await action(project)) || "Cancelled.";
    } catch (error) {
        statusText.textContent = error.message || "Check that the project is open and try again.";
    } finally {
        saveButton.disabled = addButton.disabled = false;
    }
}

function save() { return run(saveFrame); }
function add() { return run(addSequence); }

entrypoints.setup({
    panels: {
        studioExchange: {
            show() {
                saveButton.addEventListener("click", save);
                addButton.addEventListener("click", add);
            },
            hide() {
                saveButton.removeEventListener("click", save);
                addButton.removeEventListener("click", add);
            }
        }
    }
});
