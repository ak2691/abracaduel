/** The five arenas (server/index.ts picks one of these per online match). `at`: where the photo's horizon is (0 top,
 *  1 bottom); `dim`: how much it's darkened for the HUD. */
export const ARENAS = [
  { name: 'fire', at: 0.62, dim: 0, floor: ['#4b2322', '#241a26', '#15131d'], line: '#e08a62', stone: ['#2b2029', '#8e4634', '#3d2c35'] },
  { name: 'ice', at: 0.47, dim: 0.42, floor: ['#5f86a3', '#25384f', '#131a28'], line: '#d3efff', stone: ['#24344a', '#7fb0cf', '#38506b'] },
  { name: 'water', at: 0.52, dim: 0.46, floor: ['#3c6470', '#1a323d', '#0f1920'], line: '#a9dbe2', stone: ['#1e3338', '#5c8f8a', '#30494d'] },
  { name: 'earth', at: 0.6, dim: 0.48, floor: ['#8a4b33', '#3c241e', '#1b1215'], line: '#ffc79a', stone: ['#3a211b', '#b4603c', '#573228'] },
  { name: 'lightning', at: 0.77, dim: 0.15, floor: ['#4a4030', '#20242c', '#11141b'], line: '#ffe58f', stone: ['#1f2630', '#5b6f7d', '#35404b'] },
]
