// Christmas Island's lights: the colours the play stage (GarlandStage, Bulb)
// and the finished picture (PictureGarland) share (PRD §3.3).

// The night behind the lights, a default for Ted (PRD §9 #6): on the cream mat
// a lit light does not show (its glow is 1.04:1 there), on this it does (10.5:1).
export const GARLAND_NIGHT = '#26375F';
// The big tree is lit: the night turns to a warm dusk, the star in a halo. Not
// the PRD's 18 % amber (§3.5): amber over this blue is its opposite and comes
// out a dirty grey.
export const GARLAND_DUSK = '#5A3A5E';
export const GARLAND_HALO = 'rgba(255,170,60,0.38)';
export const GARLAND_GLOW = '#FFF3C4';
export const GARLAND_CAP = '#5F6D7E';
export const GARLAND_LEAF = { light: '#5FA86A', deep: '#3F8A55' } as const;
export const GARLAND_RIBBON = { light: '#D94A4A', deep: '#B63724', edge: '#FFFFFF' } as const;
