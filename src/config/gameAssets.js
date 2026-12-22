export const SLOT_CHOOSER_BACKGROUND_SRC = "/assets/img/chooser/background.webp";
const localizedAsset = (ru, tg) => Object.freeze({ ru, tg });
export const resolveLocalizedAsset = (asset, language = "ru") =>
  typeof asset === "string" ? asset : asset?.[language] ?? asset?.ru ?? "";

export const GAME1_CHOOSER_TILE_SRC = localizedAsset(
  "/assets/img/chooser/localized/game1-ru.webp",
  "/assets/img/chooser/localized/game1-tg.webp",
);
export const GAME1_LOGO_SRC = localizedAsset(
  "/assets/img/localized/game1-header-ru.webp",
  "/assets/img/localized/game1-header-tg.webp",
);
export const GAME1_DOUBLE_SCENE_BACKGROUND_SRC =
  "/assets/img/game1-double-scene-background-lossless.webp";
export const GAME1_COVER_SRC =
  "/assets/img/game1-korvonsaroi-karavan-background.webp?v=20260814-purple";
export const GAME1_VIEW1_CELL_AND_VIEW2_SYMBOL_2_BACKGROUND_SRC =
  "/assets/img/game1-korvonsaroi-karavan-cell-background.webp";
export const GAME1_VIEW1_HIGHLIGHT_AND_VIEW2_SYMBOL_5_BACKGROUND_SRC =
  "/assets/img/game1-korvonsaroi-karavan-highlight-background.webp";
export const GAME1_VIEW2_SYMBOL_4_BACKGROUND_SRC =
  "/assets/img/game1-korvonsaroi-karavan-view2-symbol4-background.webp";
export const GAME1_VIEW2_SYMBOL_3_BACKGROUND_SRC =
  "/assets/img/game1-korvonsaroi-karavan-view2-symbol3-background.webp";
export const GAME1_VIEW2_SYMBOL_6_BACKGROUND_SRC =
  "/assets/img/game1-korvonsaroi-karavan-view2-symbol6-background.webp";
export const GAME1_VIEW2_SYMBOL_12_STATIC_SRC =
  "/assets/img/game1-korvonsaroi-karavan-view2-symbol12-static.webp";
export const GAME1_VIEW2_SYMBOL_0_STATIC_SRC =
  "/assets/img/game1-korvonsaroi-karavan-view2-symbol0-static.webp";
export const GAME1_VIEW2_SYMBOL_10_STATIC_SRC =
  "/assets/img/game1-korvonsaroi-karavan-view2-symbol10-static.webp";
export const GAME1_VIEW2_SYMBOL_7_STATIC_SRC =
  "/assets/img/game1-korvonsaroi-karavan-view2-symbol7-static.webp";
export const GAME1_VIEW2_SYMBOL_9_STATIC_SRC =
  "/assets/img/game1-korvonsaroi-karavan-view2-symbol9-static.webp";
export const GAME1_VIEW2_SYMBOL_8_STATIC_SRC =
  "/assets/img/game1-korvonsaroi-karavan-view2-symbol8-static.webp";
export const GAME1_VIEW2_SYMBOL_11_STATIC_SRC =
  "/assets/img/game1-korvonsaroi-karavan-view2-symbol11-static.webp";
export const GAME4_COVER_SRC = "/assets/img/game4-background-lossless.webp";
export const GAME4_LOGO_SRC = localizedAsset("/assets/img/localized/game4-header-ru.webp", "/assets/img/localized/game4-header-tg.webp");
export const GAME4_CHOOSER_TILE_SRC = localizedAsset("/assets/img/chooser/localized/game4-ru.webp", "/assets/img/chooser/localized/game4-tg.png");
export const GAME4_VIEW1_CELL_BACKGROUND_SRC = "/assets/img/game4-view1-cell-background-optimized.webp";
export const GAME4_VIEW1_HIGHLIGHT_BACKGROUND_SRC = "/assets/img/game4-view1-highlight-background-optimized.webp";
export const GAME4_VIEW2_INFO_BACKGROUND_SRC = "/assets/img/game4-view2-symbol1-background-optimized.webp";
export const GAME4_DOUBLE_SCENE_BACKGROUND_SRC = "/assets/img/game4-double-scene-bg-lossless.webp";
export const GAME4_VIEW2_SYMBOL_0_STATIC_SRC = "/assets/img/game4-view2-symbol0-static-optimized.webp";
export const GAME4_VIEW2_SYMBOL_7_STATIC_SRC = "/assets/img/game4-view2-symbol7-static-optimized.webp";
export const GAME4_VIEW2_SYMBOL_8_STATIC_SRC = "/assets/img/game4-view2-symbol8-static-optimized.webp";
export const GAME4_VIEW2_SYMBOL_9_STATIC_SRC = "/assets/img/game4-view2-symbol9-static-optimized.webp";
export const GAME4_VIEW2_SYMBOL_10_STATIC_SRC = "/assets/img/game4-view2-symbol10-static-optimized.webp";
export const GAME4_VIEW2_SYMBOL_11_STATIC_SRC = "/assets/img/game4-view2-symbol11-static-optimized.webp";
export const GAME4_VIEW2_SYMBOL_12_STATIC_SRC = "/assets/img/game4-view2-symbol12-static-optimized.webp";
export const GAME4_VIEW2_CELL_BACKGROUND_ASSETS = [
  "/assets/img/game4-view2-symbol1-background-optimized.webp",
  GAME4_VIEW1_CELL_BACKGROUND_SRC,
  "/assets/img/game4-view2-symbol3-background-optimized.webp",
  "/assets/img/game4-view2-symbol4-background-optimized.webp",
  GAME4_VIEW1_HIGHLIGHT_BACKGROUND_SRC,
  "/assets/img/game4-view2-symbol6-background-optimized.webp",
];
export const GAME6_COVER_SRC = "/assets/img/game6-background-lossless.webp";
export const GAME6_LOGO_SRC = localizedAsset("/assets/img/localized/game6-header-ru.webp", "/assets/img/localized/game6-header-tg.webp");
export const GAME6_CHOOSER_TILE_SRC = localizedAsset("/assets/img/chooser/localized/game6-ru.webp", "/assets/img/chooser/localized/game6-tg.webp");
export const GAME6_DOUBLE_SCENE_BACKGROUND_SRC =
  "/assets/img/game6-double-scene-background-lossless.webp";
export const GAME7_CHOOSER_TILE_SRC = localizedAsset("/assets/img/chooser/localized/game7-ru-v2.webp", "/assets/img/chooser/localized/game7-tg-v2.webp");
export const GAME8_CHOOSER_TILE_SRC = localizedAsset("/assets/img/chooser/localized/game8-ru-v2.webp", "/assets/img/chooser/localized/game8-tg.webp");
export const GAME8_LOGO_SRC = localizedAsset("/assets/img/localized/game8-header-ru.webp", "/assets/img/localized/game8-header-tg.webp");
export const GAME8_COVER_SRC = "/assets/img/game8-frukty-background.webp";
export const GAME8_VIEW2_SYMBOL_1_STATIC_SRC = "/assets/img/game8-frukty-view2-symbol1-static.webp";
export const GAME8_VIEW2_SYMBOL_2_STATIC_SRC = "/assets/img/game8-frukty-view2-symbol2-static.webp";
export const GAME8_VIEW2_SYMBOL_0_STATIC_SRC = "/assets/img/game8-frukty-view2-symbol0-static.webp";
export const GAME8_VIEW2_SYMBOL_3_STATIC_SRC = "/assets/img/game8-frukty-view2-symbol3-static.webp";
export const GAME8_VIEW2_SYMBOL_4_STATIC_SRC = "/assets/img/game8-frukty-view2-symbol4-static.webp";
export const GAME8_VIEW2_SYMBOL_5_STATIC_SRC = "/assets/img/game8-frukty-view2-symbol5-static.webp";
export const GAME8_VIEW2_SYMBOL_6_STATIC_SRC = "/assets/img/game8-frukty-view2-symbol6-static.webp";
export const GAME8_VIEW2_SYMBOL_7_STATIC_SRC = "/assets/img/game8-frukty-view2-symbol7-static.webp";
export const GAME7_DOUBLE_SCENE_BACKGROUND_SRC =
  "/assets/img/game7-babylon-double-scene-background-lossless.webp";
export const GAME7_COVER_SRC =
  "/assets/img/game7-babylon-background.webp";
export const GAME7_LOGO_SRC = localizedAsset("/assets/img/localized/game7-header-ru.webp", "/assets/img/localized/game7-header-tg.webp");
export const GAME7_VIEW1_CELL_AND_VIEW2_SYMBOL_2_BACKGROUND_SRC =
  "/assets/img/game7-babylon-cell-background.webp";
export const GAME7_VIEW1_HIGHLIGHT_AND_VIEW2_SYMBOL_5_BACKGROUND_SRC =
  "/assets/img/game7-babylon-highlight-background.webp";
export const GAME7_VIEW2_SYMBOL_1_BACKGROUND_SRC =
  "/assets/img/game7-babylon-view2-symbol1-background.webp";
export const GAME7_VIEW2_SYMBOL_4_BACKGROUND_SRC =
  "/assets/img/game7-babylon-view2-symbol4-background.webp";
export const GAME7_VIEW2_SYMBOL_6_BACKGROUND_SRC =
  "/assets/img/game7-babylon-view2-symbol6-background.webp";
export const GAME7_VIEW2_SYMBOL_3_BACKGROUND_SRC =
  "/assets/img/game7-babylon-view2-symbol3-background.webp";
export const GAME7_VIEW2_SYMBOL_0_STATIC_SRC =
  "/assets/img/game7-babylon-view2-symbol0-static.webp";
export const GAME7_VIEW2_SYMBOL_9_STATIC_SRC =
  "/assets/img/game7-babylon-view2-symbol9-static.webp";
export const GAME7_VIEW2_SYMBOL_7_STATIC_SRC =
  "/assets/img/game7-babylon-view2-symbol7-static.webp";
export const GAME7_VIEW2_SYMBOL_8_STATIC_SRC =
  "/assets/img/game7-babylon-view2-symbol8-static.webp";
export const GAME5_CHOOSER_TILE_SRC = localizedAsset("/assets/img/chooser/localized/game5-ru.webp", "/assets/img/chooser/localized/game5-tg.webp");
export const GAME5_COVER_SRC = "/assets/img/game5-background-lossless.webp";
export const GAME5_DOUBLE_SCENE_BACKGROUND_SRC =
  "/assets/img/game5-kadima-drevnii-double-scene-background-lossless.webp";
export const GAME5_LOGO_SRC = localizedAsset("/assets/img/localized/game5-header-ru.webp", "/assets/img/localized/game5-header-tg.webp");
export const GAME5_VIEW1_CELL_BACKGROUND_SRC = "/assets/img/game5-view1-cell-background-optimized.webp";
export const GAME5_VIEW1_HIGHLIGHT_BACKGROUND_SRC = "/assets/img/game5-view1-highlight-background-optimized.webp";
export const GAME5_VIEW2_SYMBOL_1_BACKGROUND_SRC = "/assets/img/game5-view2-symbol1-background.webp";
export const GAME5_VIEW2_SYMBOL_2_BACKGROUND_SRC = "/assets/img/game5-view2-symbol2-background.webp";
export const GAME5_VIEW2_SYMBOL_3_BACKGROUND_SRC = "/assets/img/game5-view2-symbol3-background.webp";
export const GAME5_VIEW2_SYMBOL_4_BACKGROUND_SRC = "/assets/img/game5-view2-symbol4-background.webp";
export const GAME5_VIEW2_SYMBOL_5_BACKGROUND_SRC = "/assets/img/game5-view2-symbol5-background.webp";
export const GAME5_VIEW2_SYMBOL_6_BACKGROUND_SRC = "/assets/img/game5-view2-symbol6-background.webp";
export const GAME5_VIEW2_SYMBOL_12_STATIC_SRC = "/assets/img/game5-view2-symbol12-static.webp";
export const GAME5_VIEW2_SYMBOL_0_STATIC_SRC = "/assets/img/game5-view2-symbol0-static.webp";
export const GAME5_VIEW2_SYMBOL_8_STATIC_SRC = "/assets/img/game5-view2-symbol8-static.webp";
export const GAME5_VIEW2_SYMBOL_7_STATIC_SRC = "/assets/img/game5-view2-symbol7-static.webp";
export const GAME5_VIEW2_SYMBOL_10_STATIC_SRC = "/assets/img/game5-view2-symbol10-static.webp";
export const GAME5_VIEW2_SYMBOL_11_STATIC_SRC = "/assets/img/game5-view2-symbol11-static.webp";
export const GAME5_VIEW2_SYMBOL_9_STATIC_SRC = "/assets/img/game5-view2-symbol9-static.webp";
export const GAME6_VIEW1_CELL_BACKGROUND_SRC = "/assets/img/game6-view1-cell-background-optimized.webp";
export const GAME6_VIEW1_HIGHLIGHT_BACKGROUND_SRC = "/assets/img/game6-view1-highlight-background-optimized.webp";
export const GAME6_VIEW2_SYMBOL_0_STATIC_SRC = "/assets/img/game6-view2-symbol0-static.webp";
export const GAME6_VIEW2_SYMBOL_7_STATIC_SRC = "/assets/img/game6-view2-symbol7-static.webp";
export const GAME6_VIEW2_SYMBOL_8_STATIC_SRC = "/assets/img/game6-view2-symbol8-static.webp?v=20260804-full-no-crop";
export const GAME6_VIEW2_SYMBOL_9_STATIC_SRC = "/assets/img/game6-view2-symbol9-static.webp?v=20261103-gif-source-v1";
export const GAME6_VIEW2_SYMBOL_10_STATIC_SRC = "/assets/img/game6-view2-symbol10-static.webp";
export const GAME6_VIEW2_SYMBOL_11_STATIC_SRC = "/assets/img/game6-view2-symbol11-static.webp";
export const GAME6_VIEW2_SYMBOL_12_STATIC_SRC = "/assets/img/game6-view2-symbol12-static.webp";
export const GAME6_VIEW2_CELL_BACKGROUND_ASSETS = [
  "/assets/img/game6-view2-symbol1-background.webp",
  "/assets/img/game6-view2-symbol2-background.webp",
  "/assets/img/game6-view2-symbol3-background.webp",
  "/assets/img/game6-view2-symbol4-background.webp",
  "/assets/img/game6-view2-symbol5-background.webp",
  "/assets/img/game6-view2-symbol6-background.webp",
];




export const GAME2_CHOOSER_TILE_SRC = localizedAsset("/assets/img/chooser/localized/game2-ru.webp", "/assets/img/chooser/localized/game2-tg.webp");
export const GAME2_COVER_SRC = "/assets/img/game2-background-lossless.webp";
export const GAME2_DOUBLE_SCENE_BACKGROUND_SRC =
  "/assets/img/game2-double-scene-background-lossless.webp";
export const GAME2_LOGO_SRC = localizedAsset("/assets/img/localized/game2-header-ru.webp", "/assets/img/localized/game2-header-tg.webp");
export const GAME2_VIEW2_SYMBOL_1_BACKGROUND_SRC = "/assets/img/game2-view2-symbol1-background.webp";
export const GAME2_VIEW2_SYMBOL_4_BACKGROUND_SRC = "/assets/img/game2-view2-symbol4-background.webp";
export const GAME2_VIEW2_SYMBOL_3_BACKGROUND_SRC = "/assets/img/game2-view2-symbol3-background.webp";
export const GAME2_VIEW2_SYMBOL_6_BACKGROUND_SRC = "/assets/img/game2-view2-symbol6-background.webp";
export const GAME2_VIEW2_SYMBOL_12_STATIC_SRC = "/assets/img/game2-view2-symbol12-static.webp";
export const GAME2_VIEW2_SYMBOL_0_STATIC_SRC = "/assets/img/game2-view2-symbol0-static.webp";
export const GAME2_VIEW2_SYMBOL_9_STATIC_SRC = "/assets/img/game2-view2-symbol9-static.webp";
export const GAME2_VIEW2_SYMBOL_10_STATIC_SRC = "/assets/img/game2-view2-symbol10-static.webp";
export const GAME2_VIEW2_SYMBOL_11_STATIC_SRC = "/assets/img/game2-view2-symbol11-static.webp";
export const GAME2_VIEW2_SYMBOL_7_STATIC_SRC = "/assets/img/game2-view2-symbol7-static.webp";
export const GAME2_VIEW2_SYMBOL_8_STATIC_SRC = "/assets/img/game2-view2-symbol8-static.webp";
export const GAME2_VIEW1_CELL_AND_VIEW2_SYMBOL_2_BACKGROUND_SRC =
  "/assets/img/game2-view1-cell-and-view2-symbol2-background.webp";
export const GAME2_VIEW1_HIGHLIGHT_AND_VIEW2_SYMBOL_5_BACKGROUND_SRC =
  "/assets/img/game2-view1-highlight-and-view2-symbol5-background.webp";

export const GAME3_COVER_SRC = "/assets/img/game3-background-lossless.webp";
export const GAME3_LOGO_SRC = localizedAsset("/assets/img/localized/game3-header-ru.png?v=matched-1", "/assets/img/localized/game3-header-tg.png?v=matched-1");
export const GAME3_CHOOSER_TILE_SRC = localizedAsset("/assets/img/chooser/localized/game3-ru.png?v=matched-2", "/assets/img/chooser/localized/game3-tg.png?v=matched-2");
export const GAME3_LOGO_ORNAMENT_SRC = "/assets/img/game3-logo-ornament.webp";
export const GAME3_DOUBLE_SCENE_BACKGROUND_SRC =
  "/assets/img/game3-khiradmandi-makor-double-scene-bg.avif";
export const GAME3_SHELL_ASSETS = [GAME3_COVER_SRC];
export const GAME7_SHELL_ASSETS = [
  GAME7_COVER_SRC,
  GAME7_VIEW1_HIGHLIGHT_AND_VIEW2_SYMBOL_5_BACKGROUND_SRC,
  GAME7_VIEW1_CELL_AND_VIEW2_SYMBOL_2_BACKGROUND_SRC,
];

export const GAME1_SHELL_ASSETS = [
  // Required shell and View 1 board skins decode before deferred View 2 work.
  GAME1_COVER_SRC,
  GAME1_VIEW1_HIGHLIGHT_AND_VIEW2_SYMBOL_5_BACKGROUND_SRC,
  GAME1_VIEW1_CELL_AND_VIEW2_SYMBOL_2_BACKGROUND_SRC,
];
export const LOTTERY_PAINTBRUSH_SRC = "/assets/img/paintbrush.png";
export const GAME_HOME_ICON_SRC = "/img/header/games-home.png";
export const LANGUAGE_CHOOSER_ASSETS = [
  "/img/header/flag-ru.png",
  "/img/header/flag-tg.png",
  "/img/header/language-arrow.png",
];

export const DOUBLE_SCENE_ASSET_SOURCES = Object.freeze({
  background: "/assets/img/double-scene-bg-lossless.webp",
  emptyChest: "/assets/img/double-empty-chest-lossless.avif",
  leftClosedChest: "/assets/img/double-left-chest-lossless.avif",
  rightClosedChest: "/assets/img/double-right-chest-lossless.avif",
  winningChest: "/assets/img/double-winning-chest-lossless.avif",
});

export const DOUBLE_SCENE_ASSETS = Object.values(DOUBLE_SCENE_ASSET_SOURCES);

export const SHARED_FIRST_PAINT_ASSETS = [
  "/img/ui/game-menu-close.png",
  LOTTERY_PAINTBRUSH_SRC,
  GAME_HOME_ICON_SRC,
  ...LANGUAGE_CHOOSER_ASSETS,
];

const GAME2_VIEW1_ASSETS = [
  GAME2_VIEW1_HIGHLIGHT_AND_VIEW2_SYMBOL_5_BACKGROUND_SRC,
  GAME2_VIEW1_CELL_AND_VIEW2_SYMBOL_2_BACKGROUND_SRC,
];

const GAME_FIRST_PAINT_ASSETS_BY_ID = Object.freeze({
  // Every game follows the same first-screen contract as Game 3: its own
  // background, logo, and board skins must decode before the loader clears.
  "ganchina-sokrovishch": [...SHARED_FIRST_PAINT_ASSETS, ...GAME1_SHELL_ASSETS],
  "babylon": [...SHARED_FIRST_PAINT_ASSETS, ...GAME7_SHELL_ASSETS],
  fruits: [...SHARED_FIRST_PAINT_ASSETS, GAME8_COVER_SRC],
  "marvorid-djemchug": [
    ...SHARED_FIRST_PAINT_ASSETS,
    GAME2_COVER_SRC,
    ...GAME2_VIEW1_ASSETS,
  ],
  "khiradmandi-makor": [...SHARED_FIRST_PAINT_ASSETS, ...GAME3_SHELL_ASSETS],
  egypt: [
    ...SHARED_FIRST_PAINT_ASSETS,
    GAME4_COVER_SRC,
    GAME4_VIEW1_HIGHLIGHT_BACKGROUND_SRC,
    GAME4_VIEW1_CELL_BACKGROUND_SRC,
  ],
  "kadima-drevnii": [
    ...SHARED_FIRST_PAINT_ASSETS,
    GAME5_COVER_SRC,
    GAME5_VIEW1_HIGHLIGHT_BACKGROUND_SRC,
    GAME5_VIEW1_CELL_BACKGROUND_SRC,
  ],
  "khocha-afandi": [
    ...SHARED_FIRST_PAINT_ASSETS,
    GAME6_COVER_SRC,
    GAME6_VIEW1_HIGHLIGHT_BACKGROUND_SRC,
    GAME6_VIEW1_CELL_BACKGROUND_SRC,
  ],
});

export const getGameFirstPaintAssets = (game) =>
  GAME_FIRST_PAINT_ASSETS_BY_ID[game?.id] ?? [
    ...SHARED_FIRST_PAINT_ASSETS,
    ...GAME3_SHELL_ASSETS,
  ];

export const FIRST_PAINT_GAME_IMAGE_ASSETS = SHARED_FIRST_PAINT_ASSETS;
export const STARTUP_ASSETS = {
  videos: [],
  audio: [
    "/media/eldorado-carpet-sound.a486c07e.mp3",
    "/media/carpet.ogg",
    "/media/arabic-ui-click.mp3",
    "/media/button-press-sound.mp3",
    "/media/receipt-erase.6a92056f.mp3",
    "/media/game3-total-win-v1.wav",
    "/media/arabic-lose.mp3",
    "/media/arabic-double.mp3",
    "/media/arabic-cashout.mp3",
    "/media/arabic-free-tickets.mp3",
    "/media/arabic-after-bonus.mp3",
  ],
};

export const JACKPOT_WIN_IMAGE_SOURCES = Object.freeze([
  "/assets/img/jackpot-win/panel.png",
  "/assets/img/jackpot-win/crown.png",
  "/assets/img/jackpot-win/title.png",
  "/assets/img/jackpot-win/amount-frame.png",
  "/assets/img/jackpot-win/button.png",
  "/assets/img/jackpot-win/coins-left.png",
  "/assets/img/jackpot-win/coins-right.png",
  "/assets/img/jackpot-win/glow.png",
  "/assets/img/jackpot-win/frame-flare.png",
]);

export const JACKPOT_CROWN_SOURCES = Object.freeze({
  gold: "/assets/img/chooser/jackpot/gold-crown.webp",
  silver: "/assets/img/chooser/jackpot/silver-crown.webp",
  bronze: "/assets/img/chooser/jackpot/bronze-crown.webp",
});
