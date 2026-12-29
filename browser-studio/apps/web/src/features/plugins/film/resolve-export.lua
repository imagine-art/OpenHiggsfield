-- Resolve project access adapted from samuelgursky/davinci-resolve-mcp
-- at 4014767b00cbcf9d2133353722a17bd6afa9aa5b. See resolve-MIT.txt.
local app = bmd.scriptapp("Resolve")
local project = app and app:GetProjectManager():GetCurrentProject()
if not project or not project:GetCurrentTimeline() then
    print("Open a timeline and place the playhead on the frame you want to send.")
    return
end
local fusion = app:Fusion()
local path = fusion:RequestFile("", os.date("Studio %Y-%m-%d %H-%M-%S.png"), {
    FReqS_Title = "Save this frame for Studio",
    FReqB_Saving = true,
    FReqS_Filter = "PNG image (*.png) | *.png"
})
if not path or path == "" then return end
-- Resolve can return a Fusion path map instead of the native filesystem path.
path = fusion:MapPath(path)
if not path or path == "" then
    print("Choose a local folder for the exported frame.")
    return
end
if not path:lower():match("%.png$") then path = path .. ".png" end
local existing = io.open(path, "rb")
if existing then
    existing:close()
    print("That picture already exists. Run Studio Export again and choose a new name.")
    return
end
if not project:ExportCurrentFrameAsStill(path) then
    print("The frame could not be saved. Check the playhead and choose a writable folder.")
    return
end
print("Select this picture in Studio to start editing it. " .. path)
