// Order of the pictures in assets/tex/bits.png, one under the other.
export const BITS = `deepslate tuff stone andesite cobblestone mossy_cobblestone moss_block brown_terracotta packed_mud granite polished_granite cut_copper copper_block acacia_planks honeycomb_block blackstone deepslate_tiles smooth_basalt basalt_side polished_andesite smooth_stone iron_block deepslate_diamond_ore dark_prismarine warped_planks oxidized_copper prismarine_bricks diamond_ore diamond_block nether_bricks red_nether_bricks netherrack nether_wart_block magma shroomlight obsidian crying_obsidian amethyst_block purpur_block white_terracotta birch_planks end_stone_bricks end_stone glowstone grass_block_top grass_block_side dirt farmland_moist oak_log oak_leaves sculk deepslate_bricks soul_lantern coal_ore short_grass fern poppy cornflower allium oxeye_daisy red_mushroom brown_mushroom mud polished_deepslate cobbled_deepslate deepslate_top wheat_stage0 wheat_stage1 wheat_stage2 wheat_stage3 wheat_stage4 wheat_stage5 wheat_stage6 wheat_stage7 pickaxe sword diamond wheat hitmark01 hitmark02`.split(' ');

// The way up: the blocks of each step, from the bottom to the top.
export const PALETTES = {
  stone: 'deepslate tuff stone andesite cobblestone mossy_cobblestone moss_block'.split(' '),
  bronze: 'brown_terracotta packed_mud granite polished_granite cut_copper copper_block acacia_planks honeycomb_block'.split(' '),
  iron: 'blackstone deepslate_tiles smooth_basalt basalt_side andesite polished_andesite smooth_stone iron_block'.split(' '),
  eye: 'deepslate_diamond_ore dark_prismarine warped_planks oxidized_copper prismarine_bricks diamond_ore diamond_block'.split(' '),
  nether: 'blackstone nether_bricks red_nether_bricks netherrack nether_wart_block magma shroomlight'.split(' '),
  end: 'obsidian crying_obsidian amethyst_block purpur_block white_terracotta birch_planks end_stone_bricks end_stone'.split(' '),
};
