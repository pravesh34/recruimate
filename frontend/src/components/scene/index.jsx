import { Suspense, lazy } from 'react'

// RecruiMate's own three.js scenes, code split so three.js loads only where a scene renders.
const load = () => import('./scenes')
const LazyMatchField = lazy(() => load().then((m) => ({ default: m.MatchField })))
const LazyScoringHalo = lazy(() => load().then((m) => ({ default: m.ScoringHalo })))
const LazySkillDrift = lazy(() => load().then((m) => ({ default: m.SkillDrift })))
const LazyGapRoute = lazy(() => load().then((m) => ({ default: m.GapRoute })))

const wrap = (Component) =>
  function Scene(props) {
    return (
      <Suspense fallback={<div className={props.className} />}>
        <Component {...props} />
      </Suspense>
    )
  }

export const MatchField = wrap(LazyMatchField)
export const ScoringHalo = wrap(LazyScoringHalo)
export const SkillDrift = wrap(LazySkillDrift)
export const GapRoute = wrap(LazyGapRoute)
