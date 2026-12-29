-- Media pool import and timeline creation adapted to Lua from
-- samuelgursky/davinci-resolve-mcp at 4014767b00cbcf9d2133353722a17bd6afa9aa5b
-- src/granular/media_pool.py and src/granular/timeline.py. See resolve-MIT.txt.
local app = bmd.scriptapp("Resolve")
local project = app and app:GetProjectManager():GetCurrentProject()
if not project then
    print("Open a Resolve project, then run Studio Import again.")
    return
end

local fusion = app:Fusion()
local path = fusion:RequestFile("", "", {
    FReqS_Title = "Choose a PNG or MP4 from your Studio folder",
    FReqB_SeqGather = false,
    FReqS_Filter = "Studio media (*.png *.mp4) | *.png;*.mp4"
})
if not path or path == "" then return end
path = fusion:MapPath(path)
if not path or (not path:lower():match("%.png$") and not path:lower():match("%.mp4$")) then
    print("Extract the download first and select a PNG picture or MP4 movie.")
    return
end

local pool = project:GetMediaPool()
local clips = pool and pool:ImportMedia({ path })
if not clips or not next(clips) then
    print("Resolve could not read this file. Check the media format or select another file.")
    return
end

-- Always start a new edit. Never append to the user's open timeline.
local base = "Studio " .. os.date("%Y-%m-%d %H-%M-%S")
local used = {}
for i = 1, project:GetTimelineCount() do
    local timeline = project:GetTimelineByIndex(i)
    if timeline then used[timeline:GetName()] = true end
end
local name, n = base, 1
while used[name] do
    n = n + 1
    name = base .. " " .. n
end
local timeline = pool:CreateTimelineFromClips(name, clips)
if not timeline then
    print("Your media is in the Media Pool. Select it and choose Create New Timeline Using Selected Clips.")
    return
end
if project:SetCurrentTimeline(timeline) then
    app:OpenPage("edit")
    print("Opened " .. name .. ". Keep the source file in this folder and save your project.")
else
    print("Open " .. name .. " in the Media Pool to edit your clip.")
end
