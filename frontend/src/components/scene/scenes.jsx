// Loaded lazily (see index.jsx): pulls in three.js and the scene factories.
import SceneCanvas from './SceneCanvas'
import { createMatchField } from './matchField'
import { createScoringHalo } from './scoringHalo'
import { createSkillDrift } from './skillDrift'
import { createGapRoute } from './gapRoute'

export const MatchField = ({ data, live, className, label }) => (
  <SceneCanvas factory={createMatchField} data={data} live={live} className={className} label={label} />
)
export const ScoringHalo = ({ busy, scores, labels = true, className }) => (
  <SceneCanvas factory={createScoringHalo} data={{ labels }} live={{ busy, scores }} className={className} />
)
export const SkillDrift = ({ skills, tint, className }) => (
  <SceneCanvas factory={createSkillDrift} data={{ skills, tint }} className={className} />
)
export const GapRoute = ({ role, steps, done, className, label }) => (
  <SceneCanvas factory={createGapRoute} data={{ role, steps }} live={{ done }} className={className} label={label} />
)
