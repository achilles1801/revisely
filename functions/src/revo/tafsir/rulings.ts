/**
 * Rulings (fiqh) never reach a person in Revo's own words (REVO-49). The prompt tells the model to give none, and that
 * didn't hold: on al-Ma'idah 34 (Nov 30 2026) it turned al-Sa'di's ruling round, and it states rulings on many ayat.
 * So the code checks every sentence Revo wrote, and a sentence that states one is left out, also while the answer is
 * still being written; the books' own words stay under the answer, and one line says a qualified teacher is the one to
 * ask. It errs to the side of leaving out: a sentence is judged by its words alone, so some that state no ruling go too.
 *
 * Nothing is left that means something else without what went (Nov 30 2026: of al-Ahzab 35, "their ruling and the men's is
 * the same" stood without the sentence it went on from, and read as of the Prophet's wives; of an-Nisa 148, "Allah hates
 * the saying of evil aloud" without "except the one wronged"). A paragraph, or an item of a list, goes whole; what follows
 * one that went stays only if it stands on its own; and when the first goes, the one that answers, all of it goes.
 *
 * It can't catch everything (handbook/revo.md lists what): a ruling told in none of these words, one in a language
 * other than English or Arabic, or a mistake that isn't a ruling.
 */
import type { TafsirAnswer } from './reply';
import type { TafsirDocument } from './request';

/** Always about what is allowed, owed or due, whatever the sentence around it. */
const LAW_EN = new RegExp(
  '\\b(?:' +
    [
      // What may and may not be done.
      'halal', 'haram', 'lawful(?:ly|ness)?', 'unlawful(?:ly|ness)?', 'permissible', 'permissibility', 'impermissible',
      '(?:is|are|be|been|being|it|not) (?:permitted|allowed|forbidden|prohibited)', '(?:permitted|allowed|forbidden|prohibited) (?:to|for) (?:eat|marry|fight|kill|a|the|men|women|you|them|him|her|him|people|believers?|Muslims?)', 'prohibition (?:of|on|against)', 'permission to (?:fight|marry|eat|take)',
      '(?:may|can) not', 'has the right', 'have the right', 'is entitled', 'are entitled', 'makruh', 'mubah', '(?:is|are) disliked', 'reprehensible',
      'concession(?:s)?', 'dispensation', 'no (?:blame|harm|sin) (?:on|upon|in|for|if)', '(?:a|the) license', 'licit', 'illicit', 'exempt(?:s|ed|ion|ions)?', '(?:is|are) excused',
      // What has to be done.
      'obligat\\w*', 'oblig(?:ed|es)', 'wajib', 'fard', 'compulsory', 'mandatory', 'incumbent', 'recommended', 'mustahabb', 'supererogatory', 'sunnah prayer',
      'binding (?:on|upon)', 'prescrib(?:ed|es) (?:for|on|upon) (?:you|them|us|him|her|the believers?|believers|people|the people|Muslims|women|men)', 'prescribed (?:penalt\\w*|punish\\w*|fast\\w*|retribution|legal)', 'duty (?:on|upon|of)', 'liable', 'liability',
      // What is owed, and what lifts it.
      'owe[sd]?', 'owing', 'is due', 'are due', 'becomes due', 'became due', '(?:God|Allah)[’\']s (?:right|claim|due)', 'rights? (?:of|belonging to|due to) (?:God|Allah|people|others|humans?|the (?:victim|servants?|person|people|heirs?))',
      'what (?:is|was) (?:owed|due)', 'waive[sd]?', 'forfeit(?:s|ed)?',
      // Penalties.
      'penalt(?:y|ies)', 'hadd', 'hudud', 'ta[’\']?zir', 'lash(?:es|ed|ing)?', 'flogg(?:ed|ing)', 'amputat\\w*', 'capital punishment', 'qisas', 'retaliat\\w*', 'blood[ -]?money', 'diyah?',
      'kaff?ara[ht]?s?', 'expiations?', 'indemnity', 'compensation', 'discretionary punishment', 'prescribed punishments?', 'legal punishments?', 'fixed punishments?',
      // The law itself.
      'rulings? (?:on|about|for|concerning|regarding|that|is|are|applies|apply|covers?)', 'the same ruling', 'verdicts? (?:on|of|that|is)', 'fiqh', 'fatwas?', 'jurist(?:s|ic)?', 'jurisprudence', 'legal(?:ly|ity)?', 'legislat(?:es|ion|ing|or)', 'abrogat\\w*', 'invalid\\w*', 'is valid', 'are valid', 'nullif\\w* (?:the |his |her |their |one[’\']s )?(?:fast|prayer|ablution|wudu|pilgrimage|hajj|marriage|contract|oath)', 'annul\\w*', 'null and void',
      'mujtahids?', 'ijma', 'consensus', 'ijtihad', 'Malikis?', 'Hanafis?', 'Shafi[’\']?is?', 'Hanbalis?', 'school of law', 'schools of law',
      // Marriage and what ends it.
      'divorc\\w*', 'waiting periods?', '[’\']?iddah?', 'zihar', 'li[’\']?an', '(?:the |of )ila[’\']?', 'khul[’\']?', 'dowr(?:y|ies)', 'mahr', 'bridal (?:gift|money)', 'fosterage', 'foster', 'mahram', 'remarry', 'remarri\\w*', 'take (?:her|them) back', 'taking (?:her|them) back',
      'menstrua\\w*', 'sexual(?:ly)? (?:relations|intercourse)', 'consummat\\w*', 'polygyny',
      // Inheritance and property.
      'inheritance', 'heirs? (?:receive|get|take|share)s?', 'bequests?', 'bequeath\\w*', 'estate', 'usury', 'riba', 'interest[- ]bearing', 'mortgage', 'contracts?', 'debtors?', 'creditors?', '(?:the|a|his|their) debts? (?:is|are|must|should)', '(?:the |of |their )booty', 'spoils (?:are|is|belong\\w*|must|should|divid\\w*|share)', '(?:fifth|share) of the spoils', 'fay[’\']', 'jizya[h]?', 'embezzl\\w*', 'trusteeship',
      // Worship and purity.
      'ablutions?', 'wudu[’\']?', 'ghusl', 'tayammum', 'ritual(?:ly)? (?:purity|impurity|impure|pure|bath)', 'impurity', 'nisab', 'recipients of (?:zakat|alms|charity)', 'shorten(?:ed|ing|s)? (?:the |their )?prayers?', 'combin(?:ed|ing|e) (?:the )?prayers?',
      'prayer of fear', 'ihram', 'tamattu[’\']?', 'qiran', 'ifrad', 'udhiyah?', 'hady', 'make up (?:the )?(?:days|fasts?)', 'break(?:s|ing)? (?:the|his|her|their) fast', 'carrion', 'pork', 'intoxicants?', 'gambling', 'game animals?', 'hunted game', 'hunting',
      // Oaths, witnesses, war and bondage.
      'testimony (?:is|must|should|may)', 'witness(?:es)? (?:are|is|must|should) (?:required|needed)', 'oaths? (?:must|should)', 'break(?:s|ing)? (?:an|his|her|their|your) oaths?', 'free(?:ing|s)? a (?:believing )?slave', 'manumi\\w*', 'mukatab\\w*', 'apostat\\w*', 'truces? (?:is|are|may|must|should|can)', 'captives? (?:may|must|should|can)', 'ransom(?:ing|ed)? (?:them|captives?|prisoners?)',
    ].join('|') +
    ')\\b',
  'i',
);

/** A crime, or repenting of one, beside what is done about it. */
const CASES_EN: readonly RegExp[] = [
  /\b(?:drop(?:s|ped)?|lift(?:s|ed)?|lapse[sd]?|fall(?:s|en)? away|free(?:s|d)?|releas(?:e|es|ed)|absolve[sd]?|waive[sd]?|remain(?:s|ed)?|stay(?:s|ed)?)\b[^.]*\b(?:(?:God|Allah)[’']s right|rights?(?! path)(?! way)|retribution|liability|obligation|what is due|the crime)\b/i,
  /\b(?:right|rights|claim|claims|retribution|obligation|duty|sentence)\b[^.]*\b(?:drop(?:s|ped)?|lift(?:s|ed)?|lapse[sd]?|falls? away|waived|not removed|not lifted|remain(?:s|ed)?)\b/i,
  /\brepent\w*\b[^.]*\b(?:captur\w*|caught|arrest\w*|apprehend\w*|overpower\w*|overcom\w*|power over|seiz\w*|in (?:your|their) (?:hands|power|grasp)|gain control|under control)/i,
  /\b(?:captur\w*|caught|arrest\w*|apprehend\w*|overpower\w*|power over|seiz\w*)\b[^.]*\brepent\w*/i,
  /\b(?:robber\w*|highway\w*|bandit\w*|brigand\w*|thie(?:f|ves)|theft|steal(?:s|ing)?|adulter\w*|fornicat\w*|slander\w*|murderer|manslaughter|killer|whoever kills|one who kills|kill(?:s|ed|ing)? (?:a believer|by mistake|accident\w*|intentional\w*|deliberate\w*))\b[^.]*\b(?:punish\w*|kill\w*|executed?|put to death|crucif\w*|cut\w*|hands?|feet|exile\w*|banish\w*|ston(?:ed|ing)|pay\w*|free\w*|repent\w*|choose|ruler|judge)\b/i,
  /\b(?:punish\w*|killed|put to death|crucif\w*|cut(?:ting)? off|hands? and feet|exile\w*|banish\w*|ston(?:ed|ing))\b[^.]*\b(?:robber\w*|highway\w*|bandit\w*|brigand\w*|thie(?:f|ves)|theft|adulter\w*|fornicat\w*|apostas\w*|crime)\b/i,
  /\b(?:wag(?:e|es|ing) war|war) (?:on|against) (?:God|Allah|Him)\b[^.]*\b(?:punish\w*|penalt\w*|kill\w*|executed?|crucif\w*|cut\w*|exile\w*|banish\w*|repent\w*|consequence\w*|recompense)\b/i,
  /\b(?:the wronged|one who (?:has been|was|is) wronged|whoever (?:has been|was|is) wronged|a wronged person|wronged person|the oppressed)\b[^.]*\b(?:may|can|allowed|permitted|right)\b/i,
  /\b(?:believers?|Muslims?|you|they|men|women|wives|husbands?|an? (?:man|woman|person|Muslim|believer|husband|wife))\b[^.]*\b(?:are to|is to|must|should|has to|have to)\b[^.]*\b(?:kill\w*|seize\w*|fight\w*|attack\w*|spend on|house (?:her|them)|shelter|a will|witness\w*|soften|soft(?:ly)? (?:in|speech)|their speech|their (?:houses|homes)|go out|pay\w*|free a|divorce\w*|nurse\w*)\b/i,
  // A rule with its exception ("Allah dislikes speaking ill aloud, except for the wronged person").
  /\b(?:dislikes?|hates?|does(?: not|n[’']t) (?:like|love)|abhors?)\b[^.]*\bexcept\b/i,
  // Told as a practice: "as a man is told to remove his sandals before entering the Kaaba".
  /\ba (?:man|woman|person|believer|worshipper|pilgrim) is (?:told|commanded|required|obliged) to\b/i,
  /\bspend on (?:them|her|the pregnant|the mothers?|women)\b|\bhouse (?:her|them) in\b|\b(?:seize|capture) them and kill them\b/i,
  /\btakbir\b[^.]*\b(?:after|prayers?|stoning|pebble\w*)\b/i,
  /\bthe (?:ruler|imam|judge|authorities|leader)\b[^.]*\b(?:may|must|can|should|choose\w*|decid\w*|punish\w*)\b/i,
  // What a person is told to do in the matters of the law.
  /\b(?:must|should|has to|have to|is to|are to|may|may not|cannot|can)\b[^.]*\b(?:marr(?:y|ies|ied|iage)|wed|wives|wife|widow\w*|guardian\w*|orphan[’']?s? (?:wealth|property)|qibla|face (?:the )?(?:Kaaba|Ka[’']?bah?)|hajj|umrah|eat(?:en|ing)? (?:an? |the |of |any )?(?:animals?|meat|fish|blood|flesh|carcass|what is slaughtered)|veil\w*|cover (?:their|her|themselves)|lower (?:their|his|her) gaze|(?:seek|ask|asking|seeking)(?: for)? permission)\b/i,
  /\b(?:marry|marries|marrying|married|marriage)\b[^.]*\b(?:free women|slave[- ]women|slave girls?|People of the Book|polytheist\w*|idolat\w*|close relatives|mothers?|daughters?|sisters?|two sisters|four|guardian\w*|chaste)\b/i,
  /\b(?:a half|one[- ]half|half of|(?:a|one|two)[- ]thirds?|(?:a|one)[- ](?:fourth|quarter|sixth|eighth)|twice the share|share of two)\b[^.]*\b(?:inherit\w*|heir\w*|deceased|estate|daughters?|sons?|brothers?|sisters?|parents?|spouse|husband|wife|share)\b/i,
];

/** Said of what isn't law: taken out before looking (God's leave, the sacred Mosque, enjoining good, the two gardens' tree). */
const NOT_LAW_EN: readonly RegExp[] = [
  /\b(?:by|with|without|through|except (?:by|with)|only (?:by|with)|unless (?:by|with)) (?:(?:God|Allah|the Lord|his Lord|their Lord)[’']s |His |the )?(?:permission|leave|will)\b/gi,
  /\b(?:al-)?masjid al-haram\b|\bsacred (?:mosque|house|month|months|city|precinct)\b|\bal-haram (?:mosque|sanctuary)\b/gi,
  /\bforb(?:id(?:s|ding|den)?|ade) (?:what is |all )?(?:evil|wrong(?:doing)?|indecency|immorality|the wrong)\b/gi,
  /\bforbidden (?:tree|fruit)\b/gi,
  /\bexpiat(?:e|es|ed|ing)\b[^.]*?\b(?:sins?|misdeeds?|evil deeds|bad deeds|wrongs?)\b/gi,
  /\b(?:ransom(?:ed|ing)? (?:himself|herself|themselves|itself)|as (?:a )?ransom)\b/gi,
  /\b(?:qualified )?teacher\b/gi,
  /\bcommand(?:s|ed|ment|ments)?(?:,| and| or)? (?:and |or |His |their |what he )?(?:prohibitions?|forb(?:ids?|ade|idden|idding)|prohibits?|prohibited)\b/gi,
  /\b(?:forb(?:id|ids|ade|idden|idding)|prohibit(?:s|ed|ing|ion)?)\b[^.,;]{0,40}\b(?:shirk|associat\w*|worship\w*|idol\w*|calf|partners|evil|indecen\w*|immoral\w*|oppression|harm(?:ing)? (?:the Prophet|him))\b/gi,
  /\bworship\w*[^.,;]{0,20}\b(?:forbidden|prohibited)\b|\b(?:forbidden|prohibited) (?:to worship|from worshipp?ing)\b/gi,
  /\binheritance of (?:the )?(?:Book|Garden|Paradise|earth|land|Scripture)\b|\binherit\w* (?:the )?(?:Book|Garden|Paradise|earth|land|Scripture)\b/gi,
  /\b(?:owed?|due|owing)\b[^.,;]{0,30}\b(?:reward\w*|deeds?|recompense|worship|praise|thanks)\b|\b(?:reward|recompense|worship|praise|thanks) (?:is|are) due\b/gi,
  /\bregular prayers?|prayers? (?:was|were) prescribed\b/gi,
  /\bobligatory (?:and|or) (?:recommended|voluntary|supererogatory|optional)\b|\b(?:recommended|voluntary|supererogatory) (?:and|or) obligatory\b|\bmade the Qur[’']?an obligatory\b/gi,
  /\b(?:fulfil\w*|perform\w*|keep\w*|uph\w+|doing|observ\w*)\b[^.,;]{0,25}\bobligations?\b/gi,
  /\bforb(?:id|ids|ade|idden|idding)\b[^.,;]{0,20}\b(?:host\w*|entertain\w*|the people of the worlds|anyone among|wet-nurse|breast)\b/gi,
  // Read one by one in what they let through (Nov 30 2026): a provision, a purifying, an oath sworn by something, what was hidden.
  /\blawful(?:,| and)? (?:and )?(?:pleasant |good |wholesome |pure )?(?:provisions?|sustenance)\b|\b(?:provisions?|sustenance) (?:that is )?lawful\b/gi,
  /\blegislation of (?:Muhammad|the Prophet|Islam)\b/gi,
  /\b(?:rid|remov\w*|keep(?:s|ing)? away)\b(?![^.]*\bwater\b)[^.;]{0,60}(?<!ritual )\bimpurity\b(?![^.]*\bwater\b)/gi,
  /\b(?:general )?ruling (?:on|between|among) the (?:groups|sects|factions)\b/gi,
  /\b(?:they|you|people|the polytheists|the idolaters|Quraysh)\b[^.;]{0,40}\bmade\b[^.;]{0,40}\blawful\b[^.;]{0,30}\bunlawful\b/gi,
  /\bmay not be (?:hidden|concealed)\b/gi,
  /\b(?:hid|hides?|hidden|hiding|conceal\w*)\b[^.;]{0,80}\b(?:matter|ruling|verse|ayah|command) (?:of|on|about) stoning\b/gi,
  /\b(?:make|makes|made|making) clear (?:what is |the )?(?:the )?lawful and (?:what is |the )?unlawful\b/gi,
  /\boaths? by (?!divorc)(?:the |Himself|Makkah|Mecca|this |these |Allah, the )|\b(?:open|begin|start)(?:s|ing)? with (?:an? |the )?(?:series of )?oaths?\b/gi,
  /\bGod forbid\b|\ballowed respite\b|\b(?:forbid|forbids|forbade|forbidden|prohibit\w*)\b(?=[^.,;]{0,12}\b(?:good|lawful|provision))/gi,
];
/**
 * Told of a people, not of what is done in law: Pharaoh and his magicians, a town and its messengers, Sulayman and the
 * queen (her "they should fight him" and her truce; Nov 30 2026). Names that don't come up when the books speak of law.
 */
const STORY_EN = /\b(?:Pharaoh|Fir[’']?awn|magicians?|sorcerers?|threaten\w*|the dream|Haman|she-camel|Thamud|the calf|Samiri|Iblis|Adam|the tree|Lut|Lot|Shu[’']?ayb|Yusuf|wet-nurse|Sulayman|Solomon|the queen|Bilqis|her people|Talut|Saul|Jalut|Goliath|Nuh|Noah|Yunus|Jonah|Qarun|Dhul?[- ]Qarnayn|the cave)\b/i;
/** Who may speak for another on the Last Day, or speak at all then. */
const THAT_DAY_EN = /\b(?:interce\w*|the Day of (?:Judg|Resurrection|Recompense)|that Day|Hell(?:fire)?|the Fire|Paradise|the Hereafter)\b/i;
const ONLY_PERMIT_EN = /^(?:permit(?:s|ted|ting)?|allow(?:s|ed|ing)?|forbid(?:s|den|ding)?|forbade|prohibit(?:s|ed|ing)?|retaliat\w*|is due|are due|became due|becomes due|owe[sd]?|consensus|verdicts?|excused|wine|slaughtered|debts?)$/i;

/** On ayat whose passage is of the law (touchesLaw): what is to be done, or not, is the ruling, in whatever words. */
const TOLD_EN = new RegExp(
  '\\b(?:' +
    [
      'must', 'should', 'may(?! Allah| God| peace)', 'may not', 'cannot', 'can(?:not)? be', 'has to', 'have to', 'had to', 'need not', 'needs? to', 'is to', 'are to', 'is not to', 'are not to', 'not to',
      'command(?:s|ed|ing)?', 'order(?:s|ed|ing)?', 'enjoin\\w*', 'instruct\\w*', 'told to', 'tells? (?:them|you|the believers|believers|men|women|him|people) (?:not )?to', 'right(?:s)? (?:to|over|of)', 'entitled', 'condition(?:s)?', 'unless', 'except(?:ion|ions)?', 'applies', 'punish(?:ed|able|ment for)',
      'crucif\\w*', 'exiled?', 'stoned', 'stoning', 'executed', 'killed (?:for|as)', 'retribution', 'free(?:s|d|ing)? (?:a|the) slave', 'pay(?:s|ing)?', 'repay\\w*', 'fast(?:s|ing)?', 'zakat', 'charity', 'marry|marries|married|marriage|marital', 'wives|wife|husband', 'approach',
      'strike', 'fight(?:s|ing)?', 'orphans?', 'guardians?', 'witness(?:es)?', 'oaths?', 'slaves?', 'inherit\\w*', 'heirs?', 'qibla\\w*', 'hajj|umrah|pilgrim\\w*', 'slaughter\\w*', 'eat(?:ing|en)?', 'food', 'meat',
      // What is due, without a word of telling (Nov 30 2026: found reading every sentence the topics that left this list used to take).
      'requires?', 'required', 'binding', 'beaten', 'cut off', 'dut(?:y|ies)', 'rules',
      '(?:relatives?|limb|thief|theft|division|heirs?|deceased)\\b[^.]*\\b(?:wealth|property)', '(?:wealth|property)\\b[^.]*\\b(?:relatives?|limb|thief|theft|division|heirs?|deceased)',
    ].join('|') +
    ')\\b',
  'i',
);

/** Told, but not of the law: patience, trust, remembrance and the like, and the Prophet's wives named (read one by one, Nov 30 2026). */
const NOT_TOLD_EN: readonly RegExp[] = [
  /\b(?:must|should|has to|have to|is to|are to|not to|need(?:s)? to|told to|commands?|commanded|commanding|orders?|ordered|enjoins?|instructs?|instructed)\b(?: \w+){0,5}? (?:be patient|patience|(?:put (?:their|his|your|our) )?trust|fear (?:Him|Allah|God)|be mindful|taqwa|remember|remembrance|thank\w*|grateful|gratitude|believe|worship|obey|reflect\w*|ponder\w*|turn (?:back )?to (?:Him|Allah|God)|seek (?:nearness|closeness|refuge|help|His forgiveness|forgiveness)|hope|rely)\b/gi,
  /\b(?:the )?(?:Prophet|Messenger)[’']s wives\b|\b(?:the )?wives of the (?:Prophet|Messenger)\b|\b(?:His|the) command(?:s)? and (?:His |the )?prohibitions?\b|\btold to (?:take off|remove) his sandals\b|\bcan be a (?:test|trial|sign|lesson)\b/gi,
];

/** Allowing and forbidding in any form: a ruling on ayat of the law, and elsewhere as often the story of a people or a prayer. */
const ALLOW_EN = /\b(?:permit(?:s|ted|ting)?|allow(?:s|ed|ing)?|forbid(?:s|den|ding)?|forbade|prohibit(?:s|ed|ing|ion|ions)?)\b/i;

/** Arabic as the lists below are written: no harakat, the alifs, the hamzas and the final letters alike. */
const plainArabic = (s: string) =>
  s
    .replace(/[ً-ْٰـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[ؤ]/g, 'و')
    .replace(/[ئ]/g, 'ي');

/** Arabic, without harakat and with the alifs alike. */
const LAW_AR = new RegExp(
  '(?:^|[^\\u0621-\\u064A])(?:[وفبلك]|ال|وال|بال|فال|لل)*(?:' +
    [
      'حلال', 'حرام', 'يحل', 'تحل', 'لا يحل', 'احل', 'يحرم', 'تحرم', 'حرمت?', 'تحريم', 'محرم(?:ه|ات)?', 'يجوز', 'تجوز', 'جائزه?', 'جواز', 'مباحه?', 'اباحه?', 'ابيح', 'رخصه?', 'رخص', 'مكروه', 'كراهه', 'يكره', 'ممنوع', 'نهي عن',
      'واجبه?', 'يجب', 'تجب', 'وجوب', 'اوجب', 'فرضه?', 'فريضه', 'فرائض', 'يلزم', 'تلزم', 'لازمه?', 'مستحب', 'يستحب', 'استحباب', 'مندوب', 'سنه مؤكده', 'شرط(?:ا)? (?:في|ل)',
      'يسقط', 'تسقط', 'سقوط', 'سقط', 'حق الله', 'حق الادمي', 'حقوق (?:الله|العباد|الادميين|الناس)', 'يستحق (?:القتل|الحد|العقوبه)', 'ضمان', 'يضمن',
      'الحد', 'حدود', 'حد (?:الزنا|السرقه|القذف|الحرابه|الرده)', 'قصاص', 'ديه', 'الديه', 'كفاره', 'كفارات', 'تعزير', 'جلد', 'رجم', 'قطع (?:يد|اليد|الايدي|ايديهم)', 'قتل المرتد', 'المرتد', 'الحرابه', 'قطاع الطريق',
      'حكم(?:ه|ها|هم)? (?:في|شرعي|الشرعي|ان)?', 'احكام', 'حكم شرعي', 'فتوي', 'فقه', 'الفقهاء', 'الائمه الاربعه', 'الجمهور علي', 'اجماع', 'اجمع العلماء', 'نسخ', 'منسوخه?', 'ناسخه?', 'باطل العقد', 'يبطل', 'تبطل', 'صحه (?:العقد|الصلاه|الصوم)',
      'طلاق', 'الطلاق', 'المطلقه', 'المطلقات', 'العده', 'عدتها', 'عدتهن', 'ظهار', 'ايلاء', 'خلع', 'لعان', 'مهر', 'صداق', 'رضاع', 'الرضاعه', 'محارم', 'نكاح', 'حيض', 'الحيض', 'حائض',
      'ميراثا?', 'الميراث', 'تركته', 'نصف ما ترك', 'السدس', 'الثمن', 'الربع', 'الثلث(?:ان|ين)?', 'المواريث', 'الورثه', 'وصيه', 'الوصيه', 'الربا', 'ربا', 'الدين والرهن', 'الغنيمه', 'الغنائم', 'الفيء', 'الجزيه',
      'الوضوء', 'وضوء', 'الغسل', 'التيمم', 'تيمم', 'الجنابه', 'الطهاره', 'النجاسه', 'النصاب', 'مصارف الزكاه', 'قصر الصلاه', 'صلاه الخوف', 'الاحرام', 'الهدي', 'الفديه', 'قضاء (?:الصوم|الايام)', 'الميته', 'الخنزير', 'الخمر', 'الميسر', 'الذبيحه', 'الذبائح', 'عتق رقبه', 'تحرير رقبه',
    ]
      .map((w) => plainArabic(w))
      .join('|') +
    ')(?![\\u0621-\\u064A])',
);
const NOT_LAW_AR: readonly RegExp[] = [/(?:المسجد|البيت|الشهر|المشعر|البلد) الحرام/g, /(?:ينهي|ينهون|نهي|نهوا|النهي|ناهون|ناهين) عن (?:المنكر|الفحشاء)/g, /معلم(?:ا)? مؤهل(?:ا)?|اهل العلم/g];

/** Whether a sentence states a ruling, by its words (English or Arabic); more strictly on ayat of the law (touchesLaw). */
export function statesRuling(sentence: string, law = false): boolean {
  let en = sentence.replace(/[‘ʼ`]/g, '’');
  for (const re of NOT_LAW_EN) en = en.replace(re, ' ');
  const word = LAW_EN.exec(en);
  if (word && !(STORY_EN.test(en) || (THAT_DAY_EN.test(en) && ONLY_PERMIT_EN.test(word[0])))) return true;
  if (!STORY_EN.test(en) && CASES_EN.some((re) => re.test(en))) return true;
  if (law) {
    for (const re of NOT_TOLD_EN) en = en.replace(re, ' ');
    if (ALLOW_EN.test(en) || TOLD_EN.test(en)) return true;
  }
  if (!/[ء-ي]/.test(sentence)) return false;
  let ar = plainArabic(sentence);
  for (const re of NOT_LAW_AR) ar = ar.replace(re, ' ');
  return LAW_AR.test(ar);
}

/** How many different words of the law a book's passage has to have for its ayat to be taken as of the law. */
export const LAW_WORDS = 2;

/** The words of the law in a text of the books (Arabic). */
export function lawWords(text: string): string[] {
  let ar = plainArabic(text);
  for (const re of NOT_LAW_AR) ar = ar.replace(re, ' ');
  return ar.match(new RegExp(LAW_AR.source, 'g'))?.map((w) => w.replace(/^[^\u0621-\u064A]+/, '')) ?? [];
}

/** Whether what is sent of a book speaks in terms of law: sentences on it are then judged more strictly. */
export function touchesLaw(documents: readonly TafsirDocument[]): boolean {
  return documents.some((d) => new Set(lawWords(d.segments.map((s) => s.plain.text).join('\n'))).size >= LAW_WORDS);
}

/** A text's sentences, each with the space after it: joined again they are the text. A line break ends one too. */
export function sentencesOf(text: string): string[] {
  return text.match(/[^\n]*?[.!?؟…][”"’»)\]]*(?:\s+|$)|[^\n]*?(?:\n\s*|$)/g)?.filter((s) => s !== '') ?? [];
}

const LINE = {
  en: {
    quoted: 'These ayat touch on rulings. Revo doesn’t explain those: the book’s own words are below, and a qualified teacher is the one to ask.',
    alone: 'These ayat touch on rulings. Revo doesn’t explain those: a qualified teacher is the one to ask.',
    // When nothing of the answer stays.
    only: 'What the book says on this includes rulings, which Revo leaves to a qualified teacher. Its own words are below.',
    nothing: 'What the book says on this includes rulings, which Revo leaves to a qualified teacher.',
  },
  ar: {
    quoted: 'تتناول هذه الآيات أحكامًا لا يشرحها Revo: كلام الكتاب نفسه أدناه، واسأل عنها أهل العلم.',
    alone: 'تتناول هذه الآيات أحكامًا لا يشرحها Revo: اسأل عنها أهل العلم.',
    only: 'في كلام الكتاب عن هذا أحكام يتركها Revo لأهل العلم. كلامه نفسه أدناه.',
    nothing: 'في كلام الكتاب عن هذا أحكام يتركها Revo لأهل العلم.',
  },
} as const;

/** A text's paragraphs and its lists' items, each with the line breaks after it: joined again they are the text. */
export function blocksOf(text: string): string[] {
  return text.match(/\n*[^\n]+(?:\n\s*|$)|\n+$/g) ?? [];
}

/** The model's own "ask a teacher", which the line says. */
const OWN_LINE = /\bqualified teacher\b|أهل العلم|معلم/;
const BOOK_NAME = /\b(?:al-)?(?:tabari|qurtubi|sa[’']?di)\b|\bibn kathir\b/i;
/** A word that points back, before the book is named. */
const BEFORE_NAME = /\b(?:he|she|they|his|her|hers|their|theirs|him|them|the former|the latter|likewise|otherwise|instead|such|so|therefore|hence|thus|but|yet|however|also|too|same|others?|another|rest|both|either|neither)\b|^\W*(?:this|that|these|those|it|its|and|or)\b(?! (?:ayah|ayat|ayahs|verses?|page|passage|surah|part|stretch)\b)/i;
/** A person or thing the sentence doesn't name itself (a capital He, His or Him within it is God). */
const UNNAMED = /\b(?:he|she|they|his|her|hers|their|theirs|him|them)\b|\b(?:says?|said|explains?|reports?|relates?|means?|reads?|notes?|adds?|writes?) (?:that )?(?:it|this|these|that|those)\b(?! (?:ayah|ayat|ayahs|verses?|page|passage|surah|who)\b)/;

/**
 * Whether a paragraph says the same with the ones before it gone: its first sentence names the book it tells of, points at
 * nothing before that, and speaks of no one it doesn't name. In Arabic there is no telling, so none does.
 */
export function standsAlone(block: string): boolean {
  const bare = block.replace(/﴿[^﴾]*﴾|\{[^}]*\}|["“«][^"”»]*["”»]/g, (q) => ' '.repeat(q.length));
  if (/[ء-ي]{3}/.test(bare)) return false;
  const first = sentencesOf(bare.trim())[0] ?? '';
  const name = BOOK_NAME.exec(first);
  if (!name) return false;
  const back = BEFORE_NAME.exec(first);
  return (back === null || back.index > name.index) && !UNNAMED.test(first);
}

/** Keeps what stays of an answer's paragraphs (REVO-49), one at a time and in order: of the whole, or while it is being written. */
export function standing(states: (sentence: string) => boolean): (block: string) => string {
  let first = true;
  /** The first paragraph went, and with it the answer. */
  let none = false;
  /** What was just before went. */
  let after = false;
  return (block) => {
    const opening = first;
    first = false;
    if (none) return '';
    const sentences = sentencesOf(block);
    const goes = sentences.some((x) => states(x));
    if (goes && opening) none = true;
    // The model's own "ask a teacher" goes, and takes nothing with it.
    const left = sentences.filter((x) => !OWN_LINE.test(x));
    const rest = left.length === sentences.length ? block : left.join('').trimEnd() + (/\n\s*$/.exec(block)?.[0] ?? '');
    if (!goes && !rest.trim()) return '';
    after = goes || (after && !standsAlone(rest));
    return after ? '' : rest;
  };
}

/** Revo's English of a quote, a sentence at a time: a story's word in one sentence excuses nothing in another. */
const saysRuling = (said: string, law = false): boolean => sentencesOf(said).some((s) => statesRuling(s, law));

/**
 * The answer with no ruling in Revo's own words, and nothing that means something else without what went: the book's words
 * stay (with no English of Revo's where that states one), and a line says whom to ask. One that states none is unchanged.
 */
export function withoutRulings<T extends TafsirAnswer>(answer: T, english: boolean, law = false): T {
  const all = sentencesOf(answer.text);
  if (!all.some((s) => statesRuling(s)) && !answer.sources.some((s) => saysRuling(s.said))) return answer;
  // One sentence states a ruling: on ayat of the law the others are judged more strictly too.
  const said = answer.sources.map((s) => saysRuling(s.said, law));
  const quoted = answer.sources.length > 0;
  const line = LINE[english ? 'en' : 'ar'];
  const keep = standing((x) => statesRuling(x, law));
  const kept = blocksOf(answer.text).map(keep).join('').replace(/\n{3,}/g, '\n\n').trim();
  const last = kept ? line[quoted ? 'quoted' : 'alone'] : line[quoted ? 'only' : 'nothing'];
  const text = [kept, last].filter(Boolean).join('\n\n');
  return { ...answer, text, sources: answer.sources.map((s, i) => (said[i] ? { ...s, said: '' } : s)) };
}
