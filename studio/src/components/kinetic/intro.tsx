"use client";

import { useMemo, useState } from "react";
import { Pause, Play } from "lucide-react";
import { MotionPlayer, useMotionInputs, usePlan, useReducedMotion, useScene } from "@/components/motion/player";
import { motionIntro } from "@/lib/motion/intro";
import { restingTime } from "@/lib/motion/kinetic-catalog";
import styles from "./intro.module.css";

export function MotionIntro() {
  const recipe = useMemo(() => motionIntro(), []);
  const inputs = useMotionInputs(recipe);
  const scene = useScene(recipe.scene);
  const plan = usePlan(scene, recipe, inputs);
  const reduced = useReducedMotion();
  const [animate,setAnimate] = useState(true);
  return <div className={styles.motion} data-motion-intro="">
    {!plan ? <div className={styles.poster} aria-live="polite">Northline</div> : <>
      <MotionPlayer plan={plan} sources={inputs.sources} size={recipe.size} duration={recipe.duration}
        label="Northline island count" controls={false} fps={recipe.fps}
        active={animate} poster={restingTime(plan,recipe)} className={styles.player} />
      {!reduced && <button aria-label={animate?"Stop preview":"Play preview"} onClick={()=>setAnimate(on=>!on)} type="button">
        {animate ? <Pause size={18}/> : <Play size={18}/>}
      </button>}
    </>}
  </div>;
}
