import { describe, expect, it } from 'bun:test'
import { AgXToneMapping, CustomToneMapping, MeshBasicMaterial, NoToneMapping, ShaderChunk } from 'three'
import type { WebGLRenderer } from 'three'
import {
  VEILING_GLARE,
  glareAmount,
  gradeAmount,
  veilingGlare,
  CONTRAST_REACH,
  CONTRAST_TOE,
  DYE_DENSITY,
  EXPOSURE_SPAN,
  FRAME_VARYING,
  LENS_GRAIN,
  LENS_VIGNETTE,
  FILM_GLSL,
  FILM_GRADE,
  LIGHT_SOURCE,
  LIGHT_TINT,
  MESOPIC_REACH,
  MID_GREY,
  NIGHT_STEPS,
  STRENGTH_STEPS,
  SHADE_TINT,
  dyeDensity,
  film,
  installDirectFilm,
  lightSource,
  mesopic,
  nightAmount,
  packExposure,
  splitTone,
  unpackExposure,
  grainGain,
  vignette,
} from './film.ts'
import { installAerialPerspective } from './aerial.ts'
import { createLensPass } from './lens.ts'


const channels = [ 0, 1, 2 ] as const

describe('the split tone', () => {
  it('leaves the mid-tones and a zero strength alone', () => {
    for (const channel of channels) {
      expect(splitTone(0.3, channel, 1)).toBe(1)
      expect(splitTone(0.01, channel, 0)).toBe(1)
    }
  })

  it('cools the shade and warms the light', () => {
    expect(splitTone(0, 2, 1)).toBeGreaterThan(splitTone(0, 0, 1))
    expect(splitTone(2, 0, 1)).toBeGreaterThan(splitTone(2, 2, 1))
  })

  it('does not change how bright either end is', () => {
    const luma = (tint: readonly number[]) => 0.2126 * tint[0] + 0.7152 * tint[1] + 0.0722 * tint[2]
    expect(luma(SHADE_TINT)).toBeCloseTo(1, 1)
    expect(luma(LIGHT_TINT)).toBeCloseTo(1, 1)
  })
})

describe('the dye density', () => {
  it('leaves a grey and a zero grade alone', () => {
    expect(dyeDensity(0, 1)).toBe(1)
    expect(dyeDensity(1, 0)).toBe(1)
  })

  it('prints a saturated colour darker than a pale one of the same luminance', () => {
    const luminance = (c: readonly number[]): number => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722
    const pale      = [ 0.2, 0.22, 0.2 ] as const
    const scale     = luminance(pale) / luminance([ 0.05, 0.3, 0.02 ])
    const moss      = [ 0.05 * scale, 0.3 * scale, 0.02 * scale ] as const

    expect(luminance(moss)).toBeCloseTo(luminance(pale), 6)
    expect(luminance(film(moss, 1))).toBeLessThan(luminance(film(pale, 1)) * 0.92)
  })

  it('never takes more than its density, and the shader carries the same number', () => {
    expect(dyeDensity(4, 4)).toBeCloseTo(1 - DYE_DENSITY, 9)
    expect(FILM_GLSL).toContain(`1.0 - ${DYE_DENSITY.toFixed(2)} * clamp((peak`)
  })
})

describe('the grade as a whole', () => {
  const grey = (value: number) => [ value, value, value ] as const

  it('turns contrast about mid-grey as a power: the pivot and black stay put', () => {
    expect(film(grey(MID_GREY), 1)[1]).toBeCloseTo(MID_GREY, 2)
    expect(film(grey(0), 1)[1]).toBe(0)

    const luma = (c: readonly number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
    // A shade at a third of mid-grey loses no more than its reach in stops.
    const shade = luma(film(grey(0.06), 1)) / 0.06
    expect(shade).toBeLessThan(1)
    expect(shade).toBeGreaterThan(Math.pow(1 / 3, CONTRAST_REACH) * 0.9)
  })

  it('lets the contrast go in the toe: the deep shade keeps its separation', () => {
    const gain = (value: number) => film(grey(value), 1)[1] / value

    // Under the toe the grade is one gain, so a stop of shade stays a stop.
    expect(gain(CONTRAST_TOE / 4)).toBeCloseTo(gain(CONTRAST_TOE / 32), 6)
    expect(gain(CONTRAST_TOE / 4)).toBeGreaterThan(0.6)
  })

  it('is the raw render for a grey at strength zero', () => {
    for (const value of [ 0, 0.05, MID_GREY, 0.6, 1, 3 ])
      for (const channel of film(grey(value), 0))
        expect(channel).toBeCloseTo(value, 6)
  })

  it('deepens the shade and lifts the light — depth in the grey', () => {
    const luma = (c: readonly number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
    const dark = luma(film(grey(0.08), 0.78))
    const lit  = luma(film(grey(0.5), 0.78))
    expect(lit - dark).toBeGreaterThan(0.5 - 0.08)
  })

  it('leaves the print\'s shade cooler than its light', () => {
    const [ r, , b ]   = film(grey(0.03), 1)
    const [ lr, , lb ] = film(grey(0.9), 1)
    expect(b).toBeGreaterThan(r)
    expect(lr / lb).toBeGreaterThan(r / b)
  })

  it('never returns a negative or non-finite channel', () => {
    for (const strength of [ 0, 0.5, 1 ])
      for (const colour of [[ 0, 0, 0 ], [ 8, 0, 0 ], [ 0.2, 0.9, 0.1 ], [ 4, 4, 4 ]] as const)
        for (const channel of film(colour, strength)) {
          expect(Number.isFinite(channel)).toBe(true)
          expect(channel).toBeGreaterThanOrEqual(0)
        }
  })
})

describe('the film on a tier with no post chain', () => {
  it('carries exposure, grade, lens and night through one uniform', () => {
    for (const exposure of [ 0.4, 0.98, 1.6 ])
      for (const strength of [ 0, 0.38, 0.78, 1 ])
        for (const lens of [ 0, 0.35, 1 ])
          for (const night of [ 0, 0.6, 1 ]) {
            // As the gpu holds it: a 32-bit float.
            const back = unpackExposure(Math.fround(packExposure(exposure, strength, lens, night)))
            expect(back.exposure).toBeCloseTo(exposure, 2)
            expect(back.strength).toBeCloseTo(Math.round(strength * STRENGTH_STEPS) / STRENGTH_STEPS, 5)
            expect(back.lens).toBeCloseTo(lens, 5)
            expect(back.night).toBeCloseTo(Math.round(night * NIGHT_STEPS) / NIGHT_STEPS, 5)
          }

    expect(packExposure(EXPOSURE_SPAN, 1, 1, 1)).toBeLessThan(2 ** 16)
  })

  it('gives the frame a place on the direct path: a vignette off the aerial varying, and grain off the pixel grid', () => {
    installDirectFilm({ toneMapping: NoToneMapping } as unknown as WebGLRenderer, true)
    installAerialPerspective(60)

    const chunk = ShaderChunk.tonemapping_pars_fragment
    expect(chunk).toContain(`varying vec3 ${FRAME_VARYING}`)
    expect(chunk).toContain('gl_FragCoord')
    expect(ShaderChunk.fog_pars_vertex).toContain(`varying vec3 ${FRAME_VARYING}`)
    expect(ShaderChunk.fog_vertex).toContain(`${FRAME_VARYING} = gl_Position.xyw`)

    // The centre keeps all its light; a corner of a square frame gives up about a sixth at full lens.
    expect(vignette(0, LENS_VIGNETTE)).toBe(1)
    expect(vignette(0.5, LENS_VIGNETTE)).toBeGreaterThan(0.8)
    expect(vignette(0.5, LENS_VIGNETTE)).toBeLessThan(0.9)
    expect(vignette(0.5, 0)).toBe(1)
  })

  it('lays the grain on as a share of the light, so a shaded board is as clean as a lit one', () => {
    const swing = (light: number): number => light * (grainGain(1, LENS_GRAIN) - grainGain(0, LENS_GRAIN)) / light

    expect(swing(0.004)).toBeCloseTo(swing(0.4), 9)
    expect(swing(0.18)).toBeLessThan(0.15)
    expect((grainGain(0, LENS_GRAIN) + grainGain(1, LENS_GRAIN)) / 2).toBeCloseTo(1, 9)
  })

  it('keeps an out-of-range exposure from bleeding into the strength', () => {
    expect(unpackExposure(packExposure(EXPOSURE_SPAN * 3, 0.5)).strength).toBe(0.5)
    expect(unpackExposure(packExposure(-1, 0.5)).strength).toBe(0.5)
  })

  it('develops inside the materials: the film, then the curve the bare renderer ran', () => {
    const renderer = { toneMapping: NoToneMapping } as unknown as WebGLRenderer

    installDirectFilm(renderer, true)
    installDirectFilm(renderer, true)

    const chunk = ShaderChunk.tonemapping_pars_fragment
    expect(renderer.toneMapping).toBe(CustomToneMapping)
    expect(chunk.split('vec3 scapeFilm').length).toBe(2)
    expect(chunk).toContain('AgXToneMapping( color * ( exposure')
    expect(chunk).not.toContain('CustomToneMapping( vec3 color ) { return color; }')
  })

  it('leaves a tier with a chain on the plain curve, and its lens on the same function', () => {
    const renderer = { toneMapping: NoToneMapping } as unknown as WebGLRenderer
    installDirectFilm(renderer, false)
    expect(renderer.toneMapping).toBe(AgXToneMapping)

    const lens = createLensPass({ halation: false, grain: false })
    expect(lens.material.fragmentShader).toContain(FILM_GLSL)
    expect(lens.material.fragmentShader).not.toContain('sampler3D')
  })
})

describe('one curve', () => {
  it('develops the frame once: no second curve or display-space stock ahead of AgX', () => {
    expect(FILM_GLSL).not.toContain('sqrt')
    expect(FILM_GLSL).not.toContain('ACES')
    expect(ShaderChunk.tonemapping_pars_fragment.split('AgXToneMapping( color * ( exposure').length).toBe(2)
  })

  it('keeps detail in the deep shade: a wall at 2% and one at 5% stay apart', () => {
    const luma = (c: readonly number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
    const deep = luma(film([ 0.02, 0.02, 0.02 ], 1))
    const dark = luma(film([ 0.05, 0.05, 0.05 ], 1))
    expect(dark / deep).toBeGreaterThan(2.2)
  })
})

describe('the camera row', () => {
  it('carries the grade up to a full camera, and the glass alone past it', () => {
    expect(gradeAmount({ lens: 1 })).toBeCloseTo(FILM_GRADE, 6)
    expect(gradeAmount({ lens: 2 })).toBeCloseTo(FILM_GRADE, 6)
    expect(gradeAmount({ lens: 0.5 })).toBeCloseTo(FILM_GRADE / 2, 6)
    expect(gradeAmount({ lens: 0 })).toBe(0)
  })

  it('turns the glare with the same row, and keeps raising it past a full camera', () => {
    expect(glareAmount({ lens: 0 })).toBe(0)
    expect(glareAmount({ lens: 1.5 })).toBeGreaterThan(glareAmount({ lens: 1 }))
  })
})

describe('the print', () => {
  it('pivots the grade on the card through the iris: a metered grey card prints as itself', () => {
    for (const exposure of [ 0.8, 1.43, 2.3 ]) {
      const card  = MID_GREY / exposure
      const out   = film([ card, card, card ], 1, 0, exposure)
      const print = (0.2126 * out[0] + 0.7152 * out[1] + 0.0722 * out[2]) * exposure
      expect(print).toBeGreaterThan(MID_GREY * 0.93)
      expect(print).toBeLessThan(MID_GREY * 1.07)
    }
  })

  it('has a white in it: paint under the metered light prints over three stops above the card', () => {
    const white = film([ 0.9, 0.9, 0.9 ], FILM_GRADE)[1]
    const card  = film([ MID_GREY, MID_GREY, MID_GREY ], FILM_GRADE)[1]

    // The scene itself holds them 2.3 stops apart, and AgX's log image prints that as two greys.
    expect(Math.log2(white / card)).toBeGreaterThan(3)
  })

  it('lifts a black shadow with the glass, and leaves a grey card nearly where it was', () => {
    const mean   = [ MID_GREY, MID_GREY, MID_GREY ] as const
    const shadow = veilingGlare([ 0, 0, 0 ], mean, 1)
    expect(shadow[1]).toBeCloseTo(VEILING_GLARE * MID_GREY, 8)
    expect(veilingGlare(mean.slice() as [number, number, number], mean, 1)[1] / MID_GREY).toBeLessThan(1.05)
    expect(veilingGlare([ 0, 0, 0 ], mean, 0)[1]).toBe(0)
  })
})

describe('the eye in the dark', () => {
  const W      = [ 0.2126, 0.7152, 0.0722 ] as const
  const lum    = (c: readonly number[]): number => c[0] * W[0] + c[1] * W[1] + c[2] * W[2]
  const chroma = (c: readonly number[]): number => (Math.max(...c) - Math.min(...c)) / Math.max(...c)

  it('leaves the day exactly as it was', () => {
    expect(nightAmount(1)).toBe(0)
    for (const colour of [[ 0.02, 0.05, 0.01 ], [ 0.3, 0.06, 0.04 ], [ 2, 1.6, 1 ]] as const)
      expect(film(colour, 1, 0)).toEqual(film(colour, 1))
  })

  it('takes the colour of a moonlit field and reads it blue', () => {
    const turf = [ 0.03, 0.05, 0.02 ] as const
    const seen = mesopic(turf, 1)
    expect(chroma(seen)).toBeLessThan(chroma(turf))
    expect(seen[2]).toBeGreaterThan(seen[0])
  })

  it('darkens red against blue — the Purkinje shift', () => {
    const barn = mesopic([ 0.06, 0.01, 0.01 ], 1)
    const sea  = mesopic([ 0.01, 0.02, 0.06 ], 1)
    expect(lum(barn)).toBeLessThan(lum([ 0.06, 0.01, 0.01 ]))
    expect(lum(sea)).toBeGreaterThan(lum(barn))
  })

  it('lets a lamp keep its colour against the blue land', () => {
    const lamp = [ 3, 1.6, 0.5 ] as const
    expect(mesopic(lamp, 1)).toEqual(lamp)
  })

  it('never takes the whole pixel, and stays finite and non-negative', () => {
    const grey = mesopic([ 0, 0, 0.0001 ], 1)
    expect(grey.every(v => Number.isFinite(v) && v >= 0)).toBe(true)

    const red = mesopic([ 0.1, 0, 0 ], 1)
    expect(red[0]).toBeGreaterThan(0.1 * (1 - MESOPIC_REACH) - 1e-9)
  })

  it('is in the glsl both film paths compile', () => {
    expect(FILM_GLSL).toContain('float night')
    expect(FILM_GLSL).toContain('rodShare')
  })
})

describe('the eye on both paths', () => {
  it('declares the night the lens grades with', () => {
    const pass = createLensPass({ halation: false, grain: false })
    expect(pass.material.fragmentShader).toMatch(/uniform float [^;]*uNight/)
    expect(pass.material.fragmentShader).toContain(`scapeFilm(max(col, vec3(0.0)), ${FILM_GRADE.toFixed(2)} * glass, uNight, uExposure)`)
  })

  it('spares a light source on the direct path', () => {
    installDirectFilm({ toneMapping: NoToneMapping } as unknown as WebGLRenderer, true)
    expect(ShaderChunk.tonemapping_pars_fragment).toContain(`#ifdef ${LIGHT_SOURCE}`)
    expect(lightSource(new MeshBasicMaterial()).defines).toHaveProperty(LIGHT_SOURCE)
  })
})

describe('matter drawn by a raw shader', () => {
  it('goes through the film on the tier with no chain; only light laid over the frame does not', async () => {
    const files         = [ ...new Bun.Glob('*.ts').scanSync(import.meta.dir) ].filter(name => !name.endsWith('.test.ts'))
    const raw: string[] = []

    for (const name of files) {
      const source = await Bun.file(`${import.meta.dir}/${name}`).text()

      if (source.includes('new ShaderMaterial(') && !source.includes('AdditiveBlending') && !(/\$\{(DEVELOP|MATTER)_FRAGMENT\}/).test(source))
        raw.push(name)
    }

    expect(raw).toEqual([])
  })
})
