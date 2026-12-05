import { describe, expect, it } from "vitest";
import { poseTransforms, runnerSvg, runnerUid, STAND, traitsForBot, type RunPose } from "./runner-art";
import * as Pose from "./pet-poses";

const finite = (q: RunPose) => Object.values(q).every(v => v === undefined || Number.isFinite(v));
const US = Array.from({ length: 21 }, (_, i) => i / 20);

describe("pose builders", () => {
  it("give finite values across the whole action", () => {
    for (const u of US) {
      const t = u * 2.6;
      for (const q of [
        Pose.stand(), Pose.walk(u, u, "smile"), Pose.wave(t), Pose.hop(u), Pose.cheer(t), Pose.think(t), Pose.lookaround(u), Pose.lookprop(),
        Pose.header(t), Pose.sit(t, 16, true), Pose.sit(t, 8, true, true), Pose.sleep(), Pose.climb(t), Pose.slide(t), Pose.grab(),
        Pose.land(u, true), Pose.land(u, false), Pose.shake(t, u), Pose.sigh(u), Pose.catchBall(u), Pose.tossHead(u),
        Pose.withIdle(Pose.stand(), t * 1000, 0.3),
      ]) expect(finite(q)).toBe(true);
      for (const v of [Pose.hopLift(u), Pose.cheerLift(t), Pose.walkDx(u, 1), Pose.rockDeg(t), Pose.climbProgress(t, 2.6)]) expect(Number.isFinite(v)).toBe(true);
    }
  });

  it("sleeps with the eyes shut and cheers with both arms up", () => {
    expect(Pose.sleep().blink).toBeLessThan(0.2);
    const mid = Pose.cheer(0.2);
    expect(mid.armN).toBeGreaterThan(140);
    expect(mid.armF).toBeGreaterThan(140);
    expect(Pose.cheerLift(0.2)).toBeGreaterThan(0.9); // mid-hop
    expect(Pose.cheerLift(1.2)).toBe(0); // two hops, then still
  });

  it("climbs hand over hand: the arms swap between beats and the body rises in held steps", () => {
    const a = Pose.climb(Pose.CLIMB_BEAT * 0.6), b = Pose.climb(Pose.CLIMB_BEAT * 1.6);
    expect(Math.sign(a.armN - a.armF)).toBe(-Math.sign(b.armN - b.armF));
    const dur = Pose.CLIMB_BEAT * 4;
    const hold1 = Pose.climbProgress(Pose.CLIMB_BEAT * 0.7, dur), hold2 = Pose.climbProgress(Pose.CLIMB_BEAT * 0.95, dur);
    expect(hold1).toBeCloseTo(hold2, 9); // holds in the last 40% of a beat
    expect(Pose.climbProgress(Pose.CLIMB_BEAT * 1.3, dur)).toBeGreaterThan(hold2);
    expect(Pose.climbProgress(0, dur)).toBe(0);
    expect(Pose.climbProgress(dur, dur)).toBe(1);
  });

  it("slides with both hands up on the pole", () => {
    for (const t of [0, 0.2, 0.5]) { const q = Pose.slide(t); expect(q.armN).toBeGreaterThan(150); expect(q.armF).toBeGreaterThan(150); }
  });

  it("rests standing, or asleep for a deep loser, and the standing rest equals STAND's joints", () => {
    expect(poseTransforms(Pose.restPose(false))).toEqual(poseTransforms(STAND));
    expect(Pose.restPose(true).blink).toBeLessThan(0.2);
  });

  it("draws every new pose as a valid pet with no user text and ids from its uid", () => {
    const t = traitsForBot({ id: 7, name: "Evil <img src=x onerror=alert(1)>" });
    for (const q of [Pose.sleep(), Pose.cheer(0.2), Pose.wave(0.3), Pose.climb(0.2), Pose.sit(0.4, 16, true), Pose.catchBall(0.5), Pose.tossHead(0.4)]) {
      const uid = runnerUid("7", 3), svg = runnerSvg(t, uid, "proud", q);
      expect(svg.match(/<g\b/g)?.length).toBe(svg.match(/<\/g>/g)?.length);
      expect(svg).not.toMatch(/onerror|<img|Evil/);
      for (const id of [...svg.matchAll(/\bid="([^"]+)"/g)].map(m => m[1])) expect(id.startsWith(uid)).toBe(true);
      expect(svg).not.toMatch(/NaN|undefined/);
    }
  });
});
