import { describe, expect, test } from 'bun:test'
import { SCAPE_CONFIG } from '../config.ts'
import { SNOW_SETTLE, createSeason } from '../season.ts'
import { DRIFT_SPAN, PACK_COVER, PACK_CROWN, SNOWPACK_PARS_FRAGMENT, createYearUniforms, packCover, yearFragment } from './snowpack.ts'


describe('the snowpack', () => {
  test('a full winter hides the ground, hummocks and all, and a thaw bares the crowns first', () => {
    const winter = SCAPE_CONFIG.season.snow

    expect(packCover(winter)).toBe(1)
    expect(packCover(winter, 1)).toBe(1)
    expect(packCover(PACK_COVER[1], 1)).toBeLessThan(packCover(PACK_COVER[1]))
    expect(packCover(PACK_CROWN, 1)).toBe(0)
    expect(packCover(0)).toBe(0)
  })

  test('only the terrain drifts, and a program without the noises never asks for them', () => {
    expect(SNOWPACK_PARS_FRAGMENT).toMatch(/#ifdef USE_COLOR_ALPHA[\s\S]*vec3 scapeDrift \(\)[\s\S]*#endif/)
    expect(yearFragment({ lie: '1.0', ground: true, detail: true })).toContain('scapeDrift()')

    const bare = yearFragment({ lie: '1.0', ground: false, detail: false })

    for (const name of [ 'scapeDrift', 'scapeGlint', 'vScapeFace', 'scapeMottleHash' ])
      expect(bare).not.toContain(name)
    expect(DRIFT_SPAN[0]).toBeLessThan(DRIFT_SPAN[1])
  })

  test('the snow comes down to the water as the sea shuts, and midsummer has none', () => {
    const season = createSeason(() => SCAPE_CONFIG)
    const year   = createYearUniforms()
    const lie    = year.uniforms.uYearLie.value as number[]

    year.update(season.sample(0.5), { sun: 2, wind: 3 })
    expect(lie).toEqual([ 0, SCAPE_CONFIG.terrain.waterLevel + SCAPE_CONFIG.season.snowLine, 2, 3 ])

    const { freeze } = season.sample(0.04)

    year.update(season.state, { sun: 2, wind: 3 })
    expect(freeze).toBeGreaterThan(0.7)
    expect(lie[1]).toBeCloseTo(SCAPE_CONFIG.terrain.waterLevel + SCAPE_CONFIG.season.snowLine - SNOW_SETTLE * freeze, 9)
    expect(lie[1]).toBeLessThan(SCAPE_CONFIG.terrain.waterLevel)
  })
})
