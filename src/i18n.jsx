import { notificationKey } from "./utils/notificationKeys.js";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

const copy = {
  ru: {
    freeSpinsCompleted: "ФРИСПИНЫ ЗАВЕРШЕНЫ!",
    freeSpinsSessionWin: "Вы выиграли за Free Spins",
    freeSpinsZeroWin: "Выигрыш",
    freeSpinsCredited: "Выигрыш зачислен на баланс.",
    freeSpinsContinue: "ПРОДОЛЖИТЬ",
    freeSpinsAlreadyPaid: "Уже зачислено на баланс за эту серию",
    freeSpinHistoryMissing: "Не удалось восстановить остаток фриспинов: история начислений отсутствует. Новые спины недоступны.",
    freeSpinsMultiplierText: "МНОЖИТЕЛЬ X3",
    freeSpinsRewardText: "ВЫ ПОЛУЧИЛИ 15 ФРИСПИНОВ",
    startFreeSpinRound: "НАЧАТЬ РАУНД ФРИСПИНОВ",
    bonusRoundTitle: "БОНУСНЫЙ РАУНД",
    collectBeforeSpin: "Заберите текущий выигрыш перед началом следующего спина.",
    invalidLineCount: "Недопустимое количество линий.",
    resolveBeforeCollect: "Дождитесь подтверждения текущей операции перед получением выигрыша.",
    assetsLoadError: "Не удалось загрузить ресурсы игры. Попробуйте ещё раз.",
    hostClosed: "Игра закрыта на странице партнёра.",
    gridOutOfSync: "Состояние игрового поля рассинхронизировано. Перезагрузите игру.",
    gameNotFound: "Запрошенная игра не найдена.",
    collectionUnavailable: "Получение выигрыша временно недоступно. Ваш выигрыш ещё не зачислен.",
    authenticationFailed: "Ошибка авторизации.",
    requestFailed: "Не удалось выполнить запрос. Попробуйте позже.",
    serverTimeout: "Сервер не ответил вовремя.",
    serverUnavailable: "Сервер временно недоступен.",
    invalidBackendResponse: "Сервер вернул некорректные данные.",
    paymentUnknown: "Результат выплаты неизвестен. Дождитесь подтверждения операции.",
    backgroundLoadError: "Не удалось загрузить изображение игры.",
    enterFullscreen: "На весь экран",
    exitFullscreen: "Выйти из полноэкранного режима",
    disableSound: "Выключить звук",
    enableSound: "Включить звук",
    takeMoney: "ЗАБРАТЬ ДЕНЬГИ",
    takeWin: "\u0417\u0410\u0411\u0420\u0410\u0422\u042c \u0412\u042b\u0418\u0413\u0420\u042b\u0428",
    info: "ИНФО",
    language: "РУССКИЙ",
    menu: "МЕНЮ",
    visualization: "РЕЖИМ\nВИЗУАЛИЗАЦИИ",
    betAmount: "СУММА СТАВКИ",
    double: "\u0423\u0414\u0412\u041e\u0415\u041d\u0418\u0415",
    lotteryCombination: "ЛОТЕРЕЙНАЯ КОМБИНАЦИЯ",
    autoExpress: "АВТО ЭКСПРЕСС",
    participate: "УЧАСТВОВАТЬ\nВ ТИРАЖЕ",
    chooseCoordinateGroup: "ВЫБЕРИТЕ ГРУППУ КООРДИНАТ",
    combinationSelectorTitle: "Выбор лотерейной\nкомбинации",
    minimumPurchase: "МИНИМАЛЬНАЯ СУММА ПОКУПКИ 0.10",
    balance: "БАЛАНС",
    purchaseAmount: "СУММА ПОКУПКИ",
    cashback: "КЭШБЕК.",
    lotteryBet: "ЛОТЕРЕЙНАЯ СТАВКА",
    combination: "Комбинация",
    coordinateGroup: "включающая группу",
    coordinates: "координат:",
    orCombination: "или их сочетание",
    winningsTable: "ТАБЛИЦА ВЫИГРЫШЕЙ",
    draw: "ТИРАЖ",
    currentWin: "ТЕКУЩИЙ ВЫИГРЫШ",
    possibleWin: "ВОЗМОЖНЫЙ ВЫИГРЫШ",
    win: "ВЫИГРЫШ",
    totalWinning: "ОБЩИЙ ВЫИГРЫШ",
    lotteryConsent:
      "Выбирая лотерейную комбинацию и совершая лотерейную ставку, Вы подтверждаете свое согласие с действующими правилами проведения лотереи.",
    moreInfo: "Для получения информации\nперейдите в раздел инфо",
    left: "Левая",
    right: "Правая",
    loading: "Загрузка...",
    doubleAmount: "Сумма удвоения",
    preparing: "Подготовка модуля...",
    validating: "Проверка сессии...",
    ready: "Готово",
    processing: "Операция обрабатывается...",
    noGames: "Нет доступных игр",
    somethingWrong: "Что-то пошло не так",
    networkError: "Сетевое соединение прервано",
    recoveryRequired: "Требуется восстановление операции",
    retryCheck: "Повторить проверку",
    restartGame: "Перезапустить игру",
    backToGames: "Вернуться к списку игр",
    sessionExpired: "Сессия истекла",
    unsupported: "Эта среда не поддерживается",
    maintenance: "Модуль временно недоступен",
    invalidSession: "Недействительная сессия",
    accessDenied: "Доступ запрещен",
    configurationError: "Ошибка конфигурации",
    waitingHost: "Ожидание инициализации хоста.",
    openSignedContext:
      "Откройте модуль с действительным подписанным контекстом.",
    retry: "Повторить",
    insufficientBalance: "Недостаточно средств на балансе. Пожалуйста, пополните депозит.",
    paytableLoadError: "Не удалось загрузить таблицу выплат",
    loadingGames: "Загрузка игр...",
    play: "Играть",
    soon: "Скоро",
    previousGames: "Предыдущие игры",
    nextGames: "Следующие игры",
    gameMenu: "Меню игры",
    close: "Закрыть",
    history: "История",
    rules: "Правила",
    gameHistory: "История тиражей",
    noHistory: "История пока пуста.",
    chooseSide: "Выберите левую или правую сторону",
    superPrize: "Суперприз",
    goldBags: "Золотые мешки",
    freeSpins: "x3 бесплатных тиража",
    freeSpinsFooter: "ФРИСПИНЫ",
    dailyPool: "Ежедневный фонд",
    retryDouble: "Повторите запрос удвоения",
    chooseTicket: "Выберите лотерейную комбинацию и сумму лотерейной ставки.",
    prizeSpins: "Призовые тиражи",
    scatters: "Скаттеры",
    congratulations: "Поздравляем! Ваш выигрыш",
    ticketLost: "Билет не выиграл. Выберите комбинацию и попробуйте еще раз.",
    doubleWon: "выиграла. Удвойте снова или заберите деньги.",
    doubleLost: "проиграла.",
    doubleUnknown:
      "Результат удвоения неизвестен. Проверьте статус перед повтором.",
    initError: "Не удалось инициализировать модуль.",
    loginRequired: "Пожалуйста, войдите, чтобы играть.",
    recoveryFailed: "Не удалось восстановить состояние.",
    spinUnknown:
      "Результат тиража неизвестен. Проверьте статус перед повтором.",
    lotteryMode: "Режим лотереи",
    gameSelect: "Выбор игры",
    games: "Игры",
    visualizationModeControl: "Режим визуализации",
    visualMode: "Визуализация",
    opening: "Открытие",
    gameStatus: "Статус игры",
    unfinishedRoundMessage:
      "У вас есть незавершённый игровой раунд. Вы можете вернуться к нему позже.",
    goToGames: "Перейти в игры",
    stay: "Остаться",
    activeGame: "Активная игра",
    continueGame: "Продолжить",
    unfinishedGame: "У вас есть незавершённая игра",
    restoringGame: "Восстанавливаем игру...",
    operationPendingRecovery: "Не удалось подтвердить результат предыдущей операции. Новые спины заблокированы. Повторите проверку или обратитесь в поддержку.",
    connectionLostRecovering: "Нет соединения. Восстанавливаем подключение...",
    availableSlots: "Доступные игры",
    partnerUnavailable: "Сервис партнёра временно недоступен.",
    betRejected: "Регистрация ставки отклонена.",
  },
  tg: {
    freeSpinsCompleted: "ФРИСПИНҲО БА АНҶОМ РАСИДАНД!",
    freeSpinsSessionWin: "Бурди шумо дар Free Spins",
    freeSpinsZeroWin: "Бурд",
    freeSpinsCredited: "Бурд ба тавозун гузаронида шуд.",
    freeSpinsContinue: "ИДОМА ДОДАН",
    freeSpinsAlreadyPaid: "Барои ин давра аллакай ба тавозун гузаронида шуд",
    freeSpinHistoryMissing: "Бақияи фриспинҳо барқарор нашуд: таърихи мукофотҳо мавҷуд нест. Спинҳои нав дастнорасанд.",
    freeSpinsMultiplierText: "ЗАРБКУНАНДА X3",
    freeSpinsRewardText: "ШУМО 15 ТИРАЖИ РОЙГОН ГИРИФТЕД",
    startFreeSpinRound: "ОҒОЗИ ДАВРИ ТИРАЖҲОИ РОЙГОН",
    bonusRoundTitle: "ДАВРИ БОНУСӢ",
    collectBeforeSpin: "Пеш аз оғози чархиши нав бурди ҷориро гиред.",
    invalidLineCount: "Шумораи хатҳо нодуруст аст.",
    resolveBeforeCollect: "Пеш аз гирифтани бурд тасдиқи амалиёти ҷориро интизор шавед.",
    assetsLoadError: "Захираҳои бозӣ бор нашуданд. Бори дигар кӯшиш кунед.",
    hostClosed: "Бозӣ дар саҳифаи шарик баста шуд.",
    gridOutOfSync: "Ҳолати майдони бозӣ ҳамоҳанг нест. Бозиро аз нав бор кунед.",
    gameNotFound: "Бозии дархостшуда ёфт нашуд.",
    collectionUnavailable: "Гирифтани бурд муваққатан дастнорас аст. Бурди шумо ҳанӯз ба тавозун ворид нашудааст.",
    authenticationFailed: "Хатои авторизатсия.",
    requestFailed: "Дархост иҷро нашуд. Баъдтар кӯшиш кунед.",
    serverTimeout: "Сервер сари вақт ҷавоб надод.",
    serverUnavailable: "Сервер муваққатан дастнорас аст.",
    invalidBackendResponse: "Сервер маълумоти нодуруст баргардонд.",
    paymentUnknown: "Натиҷаи пардохт номаълум аст. Тасдиқи амалиётро интизор шавед.",
    backgroundLoadError: "Тасвири бозӣ бор нашуд.",
    enterFullscreen: "Ба экрани пурра",
    exitFullscreen: "Аз экрани пурра баромадан",
    disableSound: "Хомӯш кардани садо",
    enableSound: "Фаъол кардани садо",
    takeMoney: "ГИРИФТАНИ ПУЛ",
    takeWin: "\u0411\u0423\u0420\u0414\u0420\u041e \u0413\u0418\u0420\u0418\u0424\u0422\u0410\u041d",
    info: "МАЪЛУМОТ",
    language: "ТОҶИКӢ",
    menu: "МЕНЮ",
    visualization: "РЕЖИМИ\nНАМОИШ",
    betAmount: "МАБЛАҒИ ШАРТ",
    double: "ДУ БАРОБАР",
    lotteryCombination: "КОМБИНАТСИЯИ ЛОТЕРЕЯ",
    autoExpress: "АВТО ЭКСПРЕСС",
    participate: "ИШТИРОК ДАР\nТИРАЖ",
    chooseCoordinateGroup: "ГУРӮҲИ КООРДИНАТҲОРО ИНТИХОБ КУНЕД",
    combinationSelectorTitle: "Интихоби комбинатсияи\nлотерея",
    minimumPurchase: "ҲАДДИ АҚАЛЛИ ХАРИД 0.10",
    balance: "ТАВОЗУН",
    purchaseAmount: "МАБЛАҒИ ХАРИД",
    cashback: "КЭШБЭК.",
    lotteryBet: "ШАРТИ ЛОТЕРЕЯ",
    combination: "Комбинатсия",
    coordinateGroup: "иборат аз гурӯҳи",
    coordinates: "координатҳо:",
    orCombination: "ё омезиши онҳо",
    winningsTable: "ҶАДВАЛИ БУРДҲО",
    draw: "ТИРАЖ",
    currentWin: "БУРДИ ҶОРӢ",
    possibleWin: "БУРДИ ЭҲТИМОЛӢ",
    win: "БУРД",
    totalWinning: "БУРДИ УМУМӢ",
    lotteryConsent:
      "Бо интихоби комбинатсияи лотерея ва гузоштани шарт, Шумо розигии худро ба қоидаҳои амалкунандаи баргузории лотерея тасдиқ мекунед.",
    moreInfo: "Барои гирифтани маълумот\nба бахши маълумот гузаред",
    left: "Чап",
    right: "Рост",
    loading: "Боргирӣ...",
    doubleAmount: "Маблағи дучандкунӣ",
    preparing: "Омодасозии модул...",
    validating: "Санҷиши сессия...",
    ready: "Омода",
    processing: "Амалиёт коркард мешавад...",
    noGames: "Бозиҳои дастрас нестанд",
    somethingWrong: "Хатое рух дод",
    networkError: "Пайвасти шабака қатъ шуд",
    recoveryRequired: "Барқарорсозии амалиёт лозим аст",
    retryCheck: "Санҷишро такрор кунед",
    restartGame: "Бозиро аз нав оғоз кунед",
    backToGames: "Бозгашт ба рӯйхати бозиҳо",
    sessionExpired: "Муҳлати сессия анҷом ёфт",
    unsupported: "Ин муҳит дастгирӣ намешавад",
    maintenance: "Модул муваққатан дастнорас аст",
    invalidSession: "Сессияи нодуруст",
    accessDenied: "Дастрасӣ манъ аст",
    configurationError: "Хатои танзимот",
    waitingHost: "Интизори оғозёбии хост.",
    openSignedContext: "Модулро бо контексти имзошудаи дуруст кушоед.",
    retry: "Такрор",
    insufficientBalance: "Маблағ дар тавозун нокифоя аст. Лутфан, депозитро пур кунед.",
    paytableLoadError: "Ҷадвали пардохт бор нашуд",
    loadingGames: "Боргирии бозиҳо...",
    play: "Бозӣ",
    soon: "Ба зудӣ",
    previousGames: "Бозиҳои қаблӣ",
    nextGames: "Бозиҳои баъдӣ",
    gameMenu: "Менюи бозӣ",
    close: "Пӯшидан",
    history: "Таърих",
    rules: "Қоидаҳо",
    gameHistory: "Таърихи тиражҳо",
    noHistory: "Таърих ҳоло холӣ аст.",
    chooseSide: "Тарафи чап ё ростро интихоб кунед",
    superPrize: "Шоҳҷоиза",
    goldBags: "Халтаҳои тилло",
    freeSpins: "x3 тиражи ройгон",
    freeSpinsFooter: "ФРИСПИНҲО",
    dailyPool: "Фонди ҳаррӯза",
    retryDouble: "Дархости дучандкуниро такрор кунед",
    chooseTicket: "Комбинатсияи лотерея ва маблағи шартро интихоб кунед.",
    prizeSpins: "Тиражҳои ҷоизавӣ",
    scatters: "Скаттерҳо",
    congratulations: "Табрик! Бурди шумо",
    ticketLost:
      "Билет бурд накард. Комбинатсияро интихоб карда, бори дигар кӯшиш кунед.",
    doubleWon: "бурд кард. Боз дучанд кунед ё пулро гиред.",
    doubleLost: "бохт.",
    doubleUnknown:
      "Натиҷаи дучандкунӣ номаълум аст. Пеш аз такрор ҳолатро санҷед.",
    initError: "Модул оғоз карда нашуд.",
    loginRequired: "Лутфан, барои бозӣ ворид шавед.",
    recoveryFailed: "Ҳолат барқарор карда нашуд.",
    spinUnknown: "Натиҷаи тираж номаълум аст. Пеш аз такрор ҳолатро санҷед.",
    lotteryMode: "Реҷаи лотерея",
    gameSelect: "Интихоби бозӣ",
    games: "Бозиҳо",
    visualizationModeControl: "Реҷаи намоиш",
    visualMode: "Реҷаи намоиш",
    opening: "Кушодан",
    gameStatus: "Ҳолати бозӣ",
    unfinishedRoundMessage:
      "Шумо даври нотамоми бозӣ доред. Метавонед баъдтар ба он баргардед.",
    goToGames: "Ба бозиҳо гузаштан",
    stay: "Мондан",
    activeGame: "Бозии фаъол",
    continueGame: "Идома додан",
    unfinishedGame: "Шумо бозии нотамом доред",
    restoringGame: "Бозӣ барқарор мешавад...",
    operationPendingRecovery: "Натиҷаи амалиёти қаблиро тасдиқ кардан нашуд. Спинҳои нав бастаанд. Санҷишро такрор кунед ё ба дастгирӣ муроҷиат кунед.",
    connectionLostRecovering: "Пайваст нест. Пайвастшавӣ барқарор мешавад...",
    availableSlots: "Бозиҳои дастрас",
    partnerUnavailable: "Хидмати шарик муваққатан дастнорас аст.",
    betRejected: "Сабти шарт рад карда шуд.",
  },
};

export const getNotificationKey = (value, fallback) => notificationKey(value, copy, fallback);

const LanguageContext = createContext(null);
const LANGUAGE_TRANSITION_SILENCE_MS = 180;
const LANGUAGE_STORAGE_KEY = "hiranmandi-frame:language:v1";
export const PARTNER_LANGUAGE_EVENT = "hiranmandi-frame:partner-language";

const normalizePartnerUiLanguage = (value) => {
  const language = String(value ?? "").trim().toLowerCase().replace("-", "_");
  if (language === "ru" || language.startsWith("ru_")) return "ru";
  if (["tg", "tj"].includes(language) || language.startsWith("tg_") || language.startsWith("tj_")) return "tg";
  return null;
};

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(() => {
    try {
      const storedLanguage = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
      return copy[storedLanguage] ? storedLanguage : "ru";
    } catch {
      return "ru";
    }
  });
  const [isLanguageChanging, setIsLanguageChanging] = useState(false);

  const selectLanguage = useCallback((nextLanguage) => {
    if (!copy[nextLanguage]) return;
    setIsLanguageChanging(true);
    setLanguage(nextLanguage);
  }, []);

  const toggleLanguage = useCallback(() => {
    selectLanguage(language === "ru" ? "tg" : "ru");
  }, [language, selectLanguage]);

  useEffect(() => {
    const applyPartnerLanguage = (event) => {
      const nextLanguage = normalizePartnerUiLanguage(event.detail);
      if (nextLanguage) selectLanguage(nextLanguage);
    };
    window.addEventListener(PARTNER_LANGUAGE_EVENT, applyPartnerLanguage);
    return () => window.removeEventListener(PARTNER_LANGUAGE_EVENT, applyPartnerLanguage);
  }, [selectLanguage]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    } catch {
      // Storage can be blocked in partner iframes.
    }
  }, [language]);

  useEffect(() => {
    if (!isLanguageChanging) return undefined;

    const timer = window.setTimeout(() => {
      setIsLanguageChanging(false);
    }, LANGUAGE_TRANSITION_SILENCE_MS);

    return () => window.clearTimeout(timer);
  }, [isLanguageChanging, language]);

  const value = useMemo(
    () => ({
      language,
      isLanguageChanging,
      selectLanguage,
      toggleLanguage,
      t: (key) => copy[language][key] ?? copy.ru[key] ?? key,
    }),
    [isLanguageChanging, language, selectLanguage, toggleLanguage],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export const useLanguage = () => useContext(LanguageContext);
