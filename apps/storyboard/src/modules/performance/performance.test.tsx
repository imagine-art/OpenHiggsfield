// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { sampleProject } from "../../core/model.ts";
import { getState, resetStore, selectShot, updateShot } from "../../core/store.ts";
import { direction, previous, put, read, type Cue } from "./cues.ts";
import performance from "./index.tsx";

beforeEach(() => { localStorage.clear(); resetStore(); });
afterEach(cleanup);

test("two actors can react at the same instant without replacing each other", () => {
  const p = sampleProject();
  const shot = p.shots[0]!;
  p.characters.push({...p.characters[0]!, id:"second", name:"Pilot"});
  shot.characterIds.push("second");
  const cue: Cue = {actor:"second", mood:"alarm", at:25, level:10, note:""};
  const both = put([cue], {...cue, actor:shot.characterIds[0]!, mood:"relief"});
  shot.extras.performance = put(both, {...cue, mood:"resolve", note:"hold still"});
  expect(read(shot)).toHaveLength(2);
  expect(direction(p,shot)).toContain("1s · Pilot — subtle resolve. hold still");
  shot.durationSec = 6;
  expect(direction(p,shot)).toContain("1.5s · Pilot");
  shot.characterIds.pop();
  expect(direction(p,shot)).not.toContain("Pilot");
});

test("rejects malformed or duplicate imported beats", () => {
  const shot = sampleProject().shots[0]!;
  const cue = {actor:"a",mood:"alarm",at:0,level:5,note:""};
  shot.extras.performance = [null, cue, cue, {...cue,at:1,mood:"constructor"}, {...cue,at:101}, {...cue,at:9,level:0}];
  expect(read(shot)).toEqual([cue]);
});

test("only carries from the immediately preceding shot and matching actor", () => {
  const p = sampleProject();
  const actor = p.characters[0]!.id;
  p.shots[0]!.extras.performance = [{actor,at:90,level:80,mood:"alarm",note:""}];
  expect(previous(p,p.shots[1]!,actor)?.mood).toBe("alarm");
  expect(previous(p,p.shots[2]!,actor)).toBeUndefined();
  expect(previous(p,p.shots[1]!,"other")).toBeUndefined();
});

test("saves a cue, reopens it and carries the feeling without the old action", () => {
  const [first,second] = getState().project.shots;
  updateShot(first!.id,{extras:{other:3}});
  render(<performance.Component/>);
  fireEvent.change(screen.getByLabelText("Cue position"), {target:{value:"75"}});
  fireEvent.click(screen.getByText("Alarm"));
  fireEvent.change(screen.getByLabelText("Visible action"), {target:{value:"drop the key"}});
  expect(getState().project.shots[0]!.extras.other).toBe(3);
  cleanup();
  resetStore();
  expect(read(getState().project.shots[0]!)[0]?.note).toBe("drop the key");
  selectShot(second!.id);
  render(<performance.Component/>);
  fireEvent.click(screen.getByText(/Open with previous alarm/));
  expect(read(getState().project.shots[1]!)[0]).toMatchObject({at:0,note:"",mood:"alarm"});
  fireEvent.click(screen.getByText("Remove cue"));
  expect(read(getState().project.shots[1]!)).toEqual([]);
  expect(read(getState().project.shots[0]!)).toHaveLength(1);
});
