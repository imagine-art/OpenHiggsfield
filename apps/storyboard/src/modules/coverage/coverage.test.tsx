// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { sampleProject } from "../../core/model.ts";
import { getState, resetStore } from "../../core/store.ts";
import { crossing, insert, plan, project, reopen, setups } from "./geometry.ts";
import coverage from "./index.tsx";

beforeEach(()=>{localStorage.clear();resetStore()});
afterEach(cleanup);

test("only reversing the side reverses screen direction",()=>{
  for (const angle of [-180,-145,-30,0,45,145,180]) {
    const s={...setups[0]!,angle};
    expect(project(s,-1,1.58).x < project(s,1,1.58).x).toBe(Math.abs(angle)<90);
  }
  expect(crossing(0,90)).toBe("on axis");
  expect(crossing(-90,0)).toBe("on axis");
  expect(crossing(160,-160)).toBe("same side");
});

test("reaction close-ups keep the target centered as the camera moves",()=>{
  for(const s of setups.filter(s=>s.framing==="close-up")){
    for(const angle of [-120,0,57]){
      const head=project({...s, angle, height:2},s.target,1.57);
      expect(head.x).toBeCloseTo(120);
      expect(head.y).toBeCloseTo(67.5);
    }
  }
});

test("evaluates adjacent cuts in selection order",()=>{
  const p=sampleProject(), a=setups[0]!, b={...setups[1]!,angle:125};
  expect(plan(p,p.shots[0]!,[a,b,b,a]).map(item=>item.side))
    .toEqual(["same side","crosses axis","same side","crosses axis"]);
});

test("adds fresh shots without inheriting footage or changing neighboring shots",()=>{
  const p=sampleProject(), s=p.shots[0]!;
  s.videoId="keep";
  const next=insert(p,s.id,[setups[4]!,setups[7]!]);
  expect(next.shots[0]).toBe(s);
  expect(next.shots[3]).toBe(p.shots[1]);
  expect(next.shots[1]!.videoId).toBeUndefined();
  expect(next.shots[1]!.characterIds).toEqual(s.characterIds);
  expect(next.shots[1]!.id).not.toBe(next.shots[2]!.id);
  expect(insert(p,"missing",setups)).toBe(p);
});

test("previews nine views and inserts only the queued setup",()=>{
  render(<coverage.Component/>);
  expect(screen.getAllByRole("button",{pressed:false})).toHaveLength(8);
  fireEvent.click(screen.getByText("A reaction"));
  fireEvent.change(screen.getByLabelText(/Camera angle/),{target:{value:"129"}});
  fireEvent.click(screen.getByText("Add to plan"));
  expect(screen.getByText("1 · crosses axis")).toBeTruthy();
  fireEvent.click(screen.getByText("Insert selected shots (1)"));
  resetStore();
  expect(getState().project.shots[1]!.action).toContain("129°");
  expect(getState().project.shots).toHaveLength(4);
});

test("a saved reverse setup becomes the next cut's starting side",()=>{
  const p=sampleProject();
  const next=insert(p,p.shots[0]!.id,[{...setups[4]!,angle:129}]);
  const source=next.shots[1]!;
  expect(reopen(source).index).toBe(4);
  expect(plan(next,source,[setups[0]!])[0]!.side).toBe("crosses axis");
  source.extras.coverage={title:"Master",angle:999,height:2};
  expect(reopen(source).views).toBe(setups);
});
