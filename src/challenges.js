// Hand-made puzzles. Positive rpm = clockwise on screen. The motor is locked at `motorRpm`.
export const CHALLENGES = [
  { id: "first-mesh", title: "First mesh", motorRpm: 60, target: -30, minDepth: 1,
    blurb: "Make any gear turn at 30 rpm counter-clockwise." },
  { id: "overdrive", title: "Overdrive", motorRpm: 60, target: 180, minDepth: 1,
    blurb: "Spin a gear at 180 rpm clockwise. Tip: the motor's tooth count is yours to change." },
  { id: "crawl", title: "Slow crawl", motorRpm: 60, target: -8, minDepth: 1,
    blurb: "Gear it all the way down: 8 rpm counter-clockwise." },
  { id: "four-thirds", title: "Four thirds", motorRpm: 60, target: 45, minDepth: 1,
    blurb: "Exactly 45 rpm, clockwise." },
  { id: "long-way", title: "The long way round", motorRpm: 60, target: 60, minDepth: 4,
    blurb: "Match the motor, 60 rpm clockwise, on a gear at least four meshes away." },
  { id: "snake", title: "Gear snake", motorRpm: 30, target: -90, minDepth: 5,
    blurb: "90 rpm counter-clockwise, five or more meshes from the motor." },
];
