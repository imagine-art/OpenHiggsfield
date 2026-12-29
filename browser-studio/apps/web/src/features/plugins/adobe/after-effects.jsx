/*************************************************************************
* ADOBE CONFIDENTIAL
* ___________________
*
* Copyright 2014 Adobe Inc.
* All Rights Reserved.
*
* NOTICE: Adobe permits you to use, modify, and distribute this file in
* accordance with the terms of the Adobe license agreement accompanying
* it. If you have received this file from a source other than Adobe,
* then your use, modification, or distribution of it requires the prior
* written permission of Adobe.
**************************************************************************/
// Adapted MakeComp and NestInComp from Adobe-CEP/Samples, AfterEffectsPanel
// e4946b73ac1e566dced8e95dba10811c31036927. See LICENSE.txt (MIT).
// Changes: import a single file, fit it at the playhead and group the edits.
(function () {
    var folder = File($.fileName).parent;
    var image = File(folder.fsName + "/artwork.png");
    var movie = File(folder.fsName + "/artwork.mp4");
    var file = image.exists === movie.exists
        ? File.openDialog("Choose a Studio PNG or MP4")
        : (image.exists ? image : movie);
    if (!file) return;
    if (!/\.(png|mp4)$/i.test(file.name)) {
        alert("Choose a PNG or MP4, then run the script again.");
        return;
    }

    if (!app.project) {
        alert("Open or create an After Effects project first.");
        return;
    }
    var comp = app.project.activeItem;
    var inComp = comp instanceof CompItem;
    var start = inComp ? comp.time : 0;
    if (inComp && (start < 0 || start >= comp.duration)) {
        alert("Move the playhead inside the composition and try again.");
        return;
    }
    app.beginUndoGroup("Add Studio footage");
    try {
        var options = new ImportOptions(file);
        options.sequence = false;
        options.importAs = ImportAsType.FOOTAGE;
        var footage = app.project.importFile(options);
        if (!footage.hasVideo || !footage.width || !footage.height) {
            throw new Error("Choose a PNG picture or an MP4 with a video track.");
        }
        var still = footage.mainSource.isStill;
        var duration = still ? 5 : footage.duration;
        if (!inComp) {
            comp = app.project.items.addComp(
                "Studio " + footage.name, Math.max(4, footage.width), Math.max(4, footage.height),
                footage.pixelAspect, duration, still ? 30 : Math.max(1, Math.min(99, footage.frameRate))
            );
        }
        var layer = comp.layers.add(footage);
        layer.startTime = start;
        layer.inPoint = start;
        layer.outPoint = Math.min(comp.duration, start + duration);
        layer.name = "Studio " + footage.name;
        var scale = 100 * Math.min(
            comp.width * comp.pixelAspect / (footage.width * footage.pixelAspect),
            comp.height / footage.height
        );
        var transform = layer.property("ADBE Transform Group");
        transform.property("ADBE Scale").setValue([scale, scale]);
        var position = transform.property("ADBE Position");
        if (position.dimensionsSeparated) {
            position.getSeparationFollower(0).setValue(comp.width / 2);
            position.getSeparationFollower(1).setValue(comp.height / 2);
        } else {
            position.setValue([comp.width / 2, comp.height / 2]);
        }
        comp.openInViewer();
    } catch (error) {
        var note = "";
        try {
            if (layer) layer.remove();
            if (!inComp && comp instanceof CompItem) comp.remove();
            if (footage) footage.remove();
        } catch (cleanupError) {
            note = " Use Edit → Undo to remove the partial import.";
        }
        alert("Could not place the media. Check the file and try again." + note + " " + error.toString());
    } finally {
        app.endUndoGroup();
    }
}());
