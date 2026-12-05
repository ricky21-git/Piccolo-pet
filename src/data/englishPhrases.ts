/**
 * 🗣️ 英文會話練習題庫（成人生活會話）
 *
 * 每題是一個生活情境：
 * - zh：要表達的意思（中文），也用於「聽力題」的選項
 * - ask：對方先說的話（有的話會出「怎麼回比較自然」題）
 * - en：自然、道地的說法（正解）
 * - wrong：兩個常見錯誤（中式英文、文法錯、語意或場合不對），做為干擾選項
 * - tip：作答後顯示的小技巧
 */

import { ENGLISH_PHRASES_EXTRA } from './englishPhrasesExtra';
import { ENGLISH_PHRASES_MORE_1 } from './englishPhrasesMore1';
import { ENGLISH_PHRASES_MORE_2 } from './englishPhrasesMore2';

export type EnglishCategory =
  | 'greet'
  | 'cafe'
  | 'restaurant'
  | 'shopping'
  | 'directions'
  | 'travel'
  | 'work'
  | 'phone'
  | 'health'
  | 'trouble'
  | 'housing'
  | 'bank'
  | 'gym'
  | 'smalltalk'
  | 'decline'
  | 'complain'
  | 'email'
  | 'grocery'
  | 'salon'
  | 'repair'
  | 'car'
  | 'immigration'
  | 'party'
  | 'school'
  | 'tech'
  | 'meeting'
  | 'service';

export interface EnglishPhrase {
  id: string;
  cat: EnglishCategory;
  zh: string;
  ask?: string;
  en: string;
  wrong: [string, string];
  tip: string;
}

export interface EnglishCategoryConfig {
  id: EnglishCategory;
  emoji: string;
  name: string;
  /** 進階會話（語氣、用字更講究） */
  advanced?: boolean;
}

export const ENGLISH_CATEGORIES: readonly EnglishCategoryConfig[] = [
  { id: 'greet', emoji: '👋', name: '寒暄社交' },
  { id: 'cafe', emoji: '☕', name: '咖啡廳' },
  { id: 'restaurant', emoji: '🍽️', name: '餐廳用餐' },
  { id: 'shopping', emoji: '🛍️', name: '逛街購物' },
  { id: 'directions', emoji: '🧭', name: '問路交通' },
  { id: 'travel', emoji: '✈️', name: '機場飯店' },
  { id: 'work', emoji: '💼', name: '職場工作' },
  { id: 'phone', emoji: '📞', name: '電話預約' },
  { id: 'health', emoji: '💊', name: '看醫生' },
  { id: 'trouble', emoji: '🆘', name: '突發狀況' },
  { id: 'housing', emoji: '🏠', name: '租屋生活' },
  { id: 'bank', emoji: '🏦', name: '銀行郵局' },
  { id: 'gym', emoji: '🏋️', name: '運動健身' },
  { id: 'grocery', emoji: '🛒', name: '超市採買' },
  { id: 'salon', emoji: '💇', name: '美髮美容' },
  { id: 'repair', emoji: '🔧', name: '修繕維修' },
  { id: 'car', emoji: '🚗', name: '租車加油' },
  { id: 'immigration', emoji: '🛂', name: '旅行入境' },
  { id: 'party', emoji: '🎉', name: '聚會社交' },
  { id: 'school', emoji: '🏫', name: '孩子學校' },
  { id: 'tech', emoji: '💻', name: '科技網路' },
  { id: 'smalltalk', emoji: '💬', name: '閒聊接話', advanced: true },
  { id: 'decline', emoji: '🙅', name: '委婉拒絕', advanced: true },
  { id: 'complain', emoji: '😤', name: '抱怨客訴', advanced: true },
  { id: 'email', emoji: '✉️', name: '商務書信', advanced: true },
  { id: 'meeting', emoji: '📊', name: '商務會議', advanced: true },
  { id: 'service', emoji: '☎️', name: '客服電話', advanced: true }
];

const BASE_PHRASES: readonly EnglishPhrase[] = [
  // ==================== 👋 寒暄社交 ====================
  {
    id: 'greet-01',
    cat: 'greet',
    zh: '回應「最近好嗎？」說還不錯',
    ask: "Hey, how's it going?",
    en: "Pretty good, thanks. How about you?",
    wrong: ["I'm going to the office.", 'Yes, it is going.'],
    tip: "How's it going? 是「最近好嗎」，不是問你要去哪。回答後反問 How about you? 很自然。"
  },
  {
    id: 'greet-02',
    cat: 'greet',
    zh: '第一次見面，說很高興認識對方',
    ask: "Hi, I'm Jessica.",
    en: "Nice to meet you, Jessica. I'm Ricky.",
    wrong: ['Nice to see you again, Jessica.', 'I know you are Jessica.'],
    tip: '第一次見面用 Nice to meet you；see you again 是「再見到你」，用在已經認識的人。'
  },
  {
    id: 'greet-03',
    cat: 'greet',
    zh: '問對方週末過得如何',
    en: 'How was your weekend?',
    wrong: ['How is your weekend going to be?', 'Did you weekend?'],
    tip: '週一見到同事的萬用開場白：How was your weekend? 回答可以說 It was relaxing. / Pretty busy.'
  },
  {
    id: 'greet-04',
    cat: 'greet',
    zh: '對方說「謝謝你的幫忙」，回不客氣',
    ask: 'Thanks so much for your help!',
    en: 'No problem. Happy to help.',
    wrong: ["You're welcome to come.", "It's nothing problem."],
    tip: 'No problem. / Happy to help. / Anytime. 都是很口語的「不客氣」。'
  },
  {
    id: 'greet-05',
    cat: 'greet',
    zh: '好久不見',
    en: "Long time no see! How have you been?",
    wrong: ['Long time no look!', 'How are you been?'],
    tip: 'How have you been? 是「這陣子過得如何」，用現在完成式，問的是一段時間。'
  },
  {
    id: 'greet-06',
    cat: 'greet',
    zh: '問對方做什麼工作',
    en: 'What do you do for a living?',
    wrong: ['What is your doing job?', 'What are you doing now?'],
    tip: 'What do you do? 或 What do you do for a living? 問職業；What are you doing? 是「你現在在做什麼」。'
  },
  {
    id: 'greet-07',
    cat: 'greet',
    zh: '要先離開，客氣地道別',
    en: 'I should get going. It was great talking to you.',
    wrong: ['I must go out now. Bye bye talking.', 'I am going. You talk good.'],
    tip: 'I should get going. / I have to head out. 是自然的「我該走了」。'
  },
  {
    id: 'greet-08',
    cat: 'greet',
    zh: '沒聽清楚，請對方再說一次',
    en: "Sorry, could you say that again?",
    wrong: ['What? Say again.', 'Please repeat again one more time.'],
    tip: 'Sorry, could you say that again? 或 Sorry, I didn\'t catch that. 都很禮貌；repeat again 是重複用詞。'
  },
  {
    id: 'greet-09',
    cat: 'greet',
    zh: '對方說「我下週要結婚了！」，恭喜他',
    ask: "I'm getting married next week!",
    en: "Congratulations! That's wonderful news!",
    wrong: ['Congratulation for you!', 'Good luck to your marry!'],
    tip: 'Congratulations 一定要加 s；恭喜某事用 Congratulations on your wedding!'
  },
  {
    id: 'greet-10',
    cat: 'greet',
    zh: '邀請朋友這週五一起吃晚餐',
    en: 'Would you like to grab dinner this Friday?',
    wrong: ['Do you want eat dinner together Friday?', 'You come to dinner with me Friday, OK?'],
    tip: 'grab dinner / grab a coffee 是很口語的「一起吃個飯、喝杯咖啡」。'
  },
  {
    id: 'greet-11',
    cat: 'greet',
    zh: '婉拒邀約，說那天剛好有事',
    ask: 'Do you want to come to my party on Saturday?',
    en: "I'd love to, but I already have plans. Maybe next time?",
    wrong: ["No, I don't want.", 'I am not free time.'],
    tip: "先說 I'd love to, but... 再說原因，拒絕得很有禮貌。"
  },
  {
    id: 'greet-12',
    cat: 'greet',
    zh: '對方說他最近很累，表示關心',
    ask: "I've been so stressed out lately.",
    en: "Oh no, I'm sorry to hear that. What's going on?",
    wrong: ["That's good to hear.", 'You should not be stress.'],
    tip: "I'm sorry to hear that. 表示同情；That's good to hear. 是聽到好消息才用。"
  },

  // ==================== ☕ 咖啡廳 ====================
  {
    id: 'cafe-01',
    cat: 'cafe',
    zh: '點一杯中杯熱拿鐵',
    ask: 'Hi, what can I get for you?',
    en: "Can I get a medium hot latte, please?",
    wrong: ['I want to buy one hot latte middle.', 'Give me latte. Medium.'],
    tip: '點餐常用 Can I get...? 或 I\'d like...，比 I want 更有禮貌。'
  },
  {
    id: 'cafe-02',
    cat: 'cafe',
    zh: '回答「內用還是外帶？」說外帶',
    ask: 'For here or to go?',
    en: 'To go, please.',
    wrong: ['Take out it, please.', 'I go.'],
    tip: '美式說 to go，英式說 takeaway；內用是 for here。'
  },
  {
    id: 'cafe-03',
    cat: 'cafe',
    zh: '請店員換成燕麥奶',
    en: 'Could I get that with oat milk instead?',
    wrong: ['Change the milk to oat, can?', 'I want oat milk to replace.'],
    tip: '...instead 表示「換成」。Could I get that with...? 是客製飲料的好用句型。'
  },
  {
    id: 'cafe-04',
    cat: 'cafe',
    zh: '問店員有沒有 Wi-Fi',
    en: 'Do you have Wi-Fi here?',
    wrong: ['Is here have Wi-Fi?', 'Here has Wi-Fi or not?'],
    tip: '問有沒有某樣東西：Do you have...? 中文的「這裡有…嗎」不要直譯成 Is here have。'
  },
  {
    id: 'cafe-05',
    cat: 'cafe',
    zh: '店員問「還需要什麼嗎？」說這樣就好',
    ask: 'Anything else?',
    en: "That's all, thanks.",
    wrong: ['No more anything.', 'Finish, thank you.'],
    tip: "That's all. / That's it. / I'm good, thanks. 都是「這樣就好」。"
  },
  {
    id: 'cafe-06',
    cat: 'cafe',
    zh: '請店員少糖',
    en: 'Can you make it less sweet, please?',
    wrong: ['Little sugar, please more.', 'Please sugar down.'],
    tip: 'less sweet / half sweet / no sugar 是常見甜度說法。'
  },
  {
    id: 'cafe-07',
    cat: 'cafe',
    zh: '問這個位子有沒有人坐',
    en: 'Excuse me, is this seat taken?',
    wrong: ['Excuse me, is this seat have people?', 'Somebody sit here?'],
    tip: 'Is this seat taken? 或 Is anyone sitting here? 是問位子的標準說法。'
  },
  {
    id: 'cafe-08',
    cat: 'cafe',
    zh: '店員問名字（寫在杯子上）',
    ask: 'Can I get a name for the order?',
    en: "Sure, it's Ricky.",
    wrong: ['My name call Ricky.', 'I am called name Ricky.'],
    tip: "報名字很簡單：It's Ricky. 或 Ricky. 就好。"
  },
  {
    id: 'cafe-09',
    cat: 'cafe',
    zh: '問有沒有推薦的飲料',
    en: 'What do you recommend?',
    wrong: ['What do you suggest me to drink?', 'Recommend me something good drink.'],
    tip: 'What do you recommend? / What\'s popular here? 讓店員幫你選。'
  },
  {
    id: 'cafe-10',
    cat: 'cafe',
    zh: '飲料做錯了，客氣地說明',
    en: "Sorry, I think I ordered an iced latte, not a hot one.",
    wrong: ['You make wrong! I say ice!', 'This is not my, change.'],
    tip: 'Sorry, I think... 開頭能讓指正聽起來不衝。'
  },
  {
    id: 'cafe-11',
    cat: 'cafe',
    zh: '問可不可以刷卡',
    en: 'Do you take credit cards?',
    wrong: ['Can I swipe card?', 'Credit card OK or not OK?'],
    tip: 'Do you take credit cards? / Can I pay by card? 都可以；「刷卡」不要直譯成 swipe card。'
  },
  {
    id: 'cafe-12',
    cat: 'cafe',
    zh: '店員說「請慢用」，回謝謝',
    ask: 'Here you go. Enjoy!',
    en: 'Thank you, you too!',
    wrong: ['Enjoy yourself too much!', 'OK, I will enjoy it now.'],
    tip: '店員說 Enjoy! 很多人會順口回 You too!，雖然有點好笑但很常見，也有人只說 Thanks!'
  },

  // ==================== 🍽️ 餐廳用餐 ====================
  {
    id: 'rest-01',
    cat: 'restaurant',
    zh: '帶位員問幾位，說兩位',
    ask: 'Hi, how many?',
    en: 'Table for two, please.',
    wrong: ['We are two people come.', 'Two persons table.'],
    tip: 'Table for two, please. 最簡潔；也可以說 Just two of us.'
  },
  {
    id: 'rest-02',
    cat: 'restaurant',
    zh: '說有訂位',
    en: 'Hi, I have a reservation under Cheng.',
    wrong: ['I booked already a table, name Cheng.', 'My name is reservation Cheng.'],
    tip: '訂位用 under + 名字：a reservation under Cheng。'
  },
  {
    id: 'rest-03',
    cat: 'restaurant',
    zh: '請服務生再給一點時間看菜單',
    ask: 'Are you ready to order?',
    en: 'Could we have a few more minutes, please?',
    wrong: ['Wait, we are not ready yet look.', 'No, go away first.'],
    tip: 'Could we have a few more minutes? 或 We need a minute. 都很自然。'
  },
  {
    id: 'rest-04',
    cat: 'restaurant',
    zh: '點菜：我要牛排',
    en: "I'll have the steak, please.",
    wrong: ['I eat steak.', 'Steak for me to eat.'],
    tip: "點菜用 I'll have... 或 I'd like...，非常道地。"
  },
  {
    id: 'rest-05',
    cat: 'restaurant',
    zh: '回答牛排要幾分熟：五分熟',
    ask: 'How would you like your steak?',
    en: 'Medium, please.',
    wrong: ['Five cooked, please.', 'Half done, please.'],
    tip: '熟度：rare（一分）、medium rare（三分）、medium（五分）、medium well（七分）、well done（全熟）。'
  },
  {
    id: 'rest-06',
    cat: 'restaurant',
    zh: '告訴服務生自己對花生過敏',
    en: "I'm allergic to peanuts. Does this dish have any?",
    wrong: ['I have allergy peanut.', 'Peanut makes me sick body.'],
    tip: 'be allergic to + 食物，是說過敏最標準的句型。'
  },
  {
    id: 'rest-07',
    cat: 'restaurant',
    zh: '請服務生結帳',
    en: 'Could we get the check, please?',
    wrong: ['Buy the bill!', 'We want to pay money now.'],
    tip: '美式 check、英式 bill。中文的「買單」不要直譯成 buy the bill。'
  },
  {
    id: 'rest-08',
    cat: 'restaurant',
    zh: '想要分開付',
    en: 'Can we split the bill?',
    wrong: ['Can we AA?', 'We pay separate money.'],
    tip: 'split the bill / pay separately 是分開付；AA 制是中文用法，外國人聽不懂。'
  },
  {
    id: 'rest-09',
    cat: 'restaurant',
    zh: '吃不完，想打包',
    en: 'Could I get a box for this?',
    wrong: ['Can you pack it go home?', 'I want to take this away my house.'],
    tip: 'Could I get a box? 或 a to-go box 是打包的說法。'
  },
  {
    id: 'rest-10',
    cat: 'restaurant',
    zh: '服務生問「餐點還可以嗎？」說很好吃',
    ask: 'How is everything?',
    en: "Everything's great, thank you!",
    wrong: ['Everything is delicious food.', 'Yes, everything.'],
    tip: "How is everything? 是在問餐點滿不滿意，回 Everything's great! 或 It's delicious!"
  },
  {
    id: 'rest-11',
    cat: 'restaurant',
    zh: '想再加點一杯水',
    en: 'Could I get some more water, please?',
    wrong: ['Water add again.', 'Give me water more one.'],
    tip: 'some more + 東西 = 再多一點；也可以說 Could I get a refill?'
  },
  {
    id: 'rest-12',
    cat: 'restaurant',
    zh: '問服務生推薦什麼招牌菜',
    en: "What's your most popular dish?",
    wrong: ['Which is your shop sign food?', 'What food is number one famous?'],
    tip: '「招牌菜」可以說 signature dish 或 most popular dish，不要直譯成 sign food。'
  },

  // ==================== 🛍️ 逛街購物 ====================
  {
    id: 'shop-01',
    cat: 'shopping',
    zh: '店員問需不需要幫忙，說只是看看',
    ask: 'Can I help you find anything?',
    en: "I'm just looking, thanks.",
    wrong: ['No, I only see see.', "I don't need you."],
    tip: "I'm just looking / just browsing, thanks. 是逛街萬用句。"
  },
  {
    id: 'shop-02',
    cat: 'shopping',
    zh: '問可不可以試穿',
    en: 'Can I try this on?',
    wrong: ['Can I try to wear this?', 'I wear test this?'],
    tip: 'try on 是試穿（衣服鞋子），fitting room 是試衣間。'
  },
  {
    id: 'shop-03',
    cat: 'shopping',
    zh: '問有沒有大一號的',
    en: 'Do you have this in a larger size?',
    wrong: ['Have bigger one number?', 'This one more big have?'],
    tip: 'Do you have this in + 尺寸／顏色? 例：in a medium / in black。'
  },
  {
    id: 'shop-04',
    cat: 'shopping',
    zh: '問這個多少錢',
    en: 'How much is this?',
    wrong: ['How many money is this?', 'This is how much money?'],
    tip: '錢是不可數，用 How much；how many 用在可數名詞。'
  },
  {
    id: 'shop-05',
    cat: 'shopping',
    zh: '問現在有沒有打折',
    en: 'Is this on sale?',
    wrong: ['Is this have discount now?', 'Can cheap?'],
    tip: 'on sale = 特價中；for sale = 有在賣。差一個字意思不同！'
  },
  {
    id: 'shop-06',
    cat: 'shopping',
    zh: '想退貨',
    en: "I'd like to return this, please. Here's my receipt.",
    wrong: ['I want to back this thing.', 'Return money me.'],
    tip: 'return = 退貨，refund = 退款，exchange = 換貨。記得說 Here\'s my receipt.'
  },
  {
    id: 'shop-07',
    cat: 'shopping',
    zh: '店員問「要袋子嗎？」說不用',
    ask: 'Do you need a bag?',
    en: "No, I'm good. Thanks.",
    wrong: ['No need bag, thank.', 'No bag is OK good.'],
    tip: "I'm good. 在口語是「不用了」的意思，非常常用。"
  },
  {
    id: 'shop-08',
    cat: 'shopping',
    zh: '問試衣間在哪裡',
    en: 'Where are the fitting rooms?',
    wrong: ['Where is change clothes room?', 'Where can I change my body?'],
    tip: '試衣間美式說 fitting room 或 dressing room。'
  },
  {
    id: 'shop-09',
    cat: 'shopping',
    zh: '說要考慮一下',
    en: 'I think I need to think about it. Thanks anyway.',
    wrong: ['I go home think think.', 'Let me consider consider.'],
    tip: "I'll think about it. 是婉轉不買的說法，加 Thanks anyway 更有禮貌。"
  },
  {
    id: 'shop-10',
    cat: 'shopping',
    zh: '問這件有沒有其他顏色',
    en: 'Does this come in other colors?',
    wrong: ['This have other color?', 'Any color else this?'],
    tip: 'come in + 顏色／尺寸 表示「有…款」：It comes in blue and gray.'
  },
  {
    id: 'shop-11',
    cat: 'shopping',
    zh: '問可不可以算便宜一點',
    en: 'Is there any way you could give me a better price?',
    wrong: ['Cheap a little, OK?', 'Can you discount me more cheaper?'],
    tip: 'Could you give me a better price? / Can you do any better? 是委婉的殺價說法。'
  },
  {
    id: 'shop-12',
    cat: 'shopping',
    zh: '店員問付現還是刷卡，說刷卡',
    ask: 'Cash or card?',
    en: 'Card, please.',
    wrong: ['I brush card.', 'Swipe me.'],
    tip: '直接回 Card, please. 就好；感應付款可以說 Can I tap?'
  },

  // ==================== 🧭 問路交通 ====================
  {
    id: 'dir-01',
    cat: 'directions',
    zh: '問最近的捷運站怎麼走',
    en: 'Excuse me, how do I get to the nearest subway station?',
    wrong: ['Excuse me, where is MRT go?', 'Subway how to walk?'],
    tip: 'How do I get to...? 是問路最實用的句型；美國多說 subway，英國說 the Underground / the Tube。'
  },
  {
    id: 'dir-02',
    cat: 'directions',
    zh: '問走路要多久',
    en: 'How long does it take to walk there?',
    wrong: ['How long time walk to there?', 'Walking need how many time?'],
    tip: 'How long does it take to + 動詞? 問花多少時間。'
  },
  {
    id: 'dir-03',
    cat: 'directions',
    zh: '對方指路，確認是「直走再左轉」',
    ask: "Go straight and turn left at the second light.",
    en: 'So straight ahead, then left at the second light?',
    wrong: ['OK, left, then straight, then light.', 'I go two lights turn.'],
    tip: '把對方的指示複述一次確認，是很好的溝通習慣。light = 紅綠燈。'
  },
  {
    id: 'dir-04',
    cat: 'directions',
    zh: '跟計程車司機說要去機場',
    ask: 'Where to?',
    en: 'To the airport, please.',
    wrong: ['I want go airport.', 'Airport! Fast!'],
    tip: 'To + 地點, please. 就是最自然的上車說法。'
  },
  {
    id: 'dir-05',
    cat: 'directions',
    zh: '問這班公車有沒有到市政府',
    en: 'Does this bus go to City Hall?',
    wrong: ['This bus arrive City Hall or not?', 'Is this bus going City Hall have?'],
    tip: 'Does this bus/train go to...? 上車前確認路線。'
  },
  {
    id: 'dir-06',
    cat: 'directions',
    zh: '說自己迷路了',
    en: "I think I'm lost. Could you help me?",
    wrong: ['I lost myself.', 'I am losing the road.'],
    tip: "I'm lost. 是「我迷路了」；I lost my way 也可以，但 I lost myself 是錯的。"
  },
  {
    id: 'dir-07',
    cat: 'directions',
    zh: '問附近有沒有便利商店',
    en: 'Is there a convenience store around here?',
    wrong: ['Here near have 7-11?', 'Is there have a store near?'],
    tip: 'Is there a... around here / nearby? 問附近有沒有某地方。'
  },
  {
    id: 'dir-08',
    cat: 'directions',
    zh: '問下一班火車幾點',
    en: 'What time is the next train?',
    wrong: ['Next train is when time?', 'When the next train come?'],
    tip: 'What time is the next...? 或 When does the next train leave?'
  },
  {
    id: 'dir-09',
    cat: 'directions',
    zh: '請司機在前面停車',
    en: 'You can drop me off right here, thanks.',
    wrong: ['Stop down here me.', 'I get off car here please stop.'],
    tip: 'drop me off = 讓我下車。搭計程車、朋友送你都能用。'
  },
  {
    id: 'dir-10',
    cat: 'directions',
    zh: '問在哪一站換車',
    en: 'Where do I need to transfer?',
    wrong: ['Which station I change car?', 'Where do I exchange the train?'],
    tip: 'transfer / change trains 都是轉乘。'
  },
  {
    id: 'dir-11',
    cat: 'directions',
    zh: '對方問路，說自己也不是本地人',
    ask: 'Excuse me, do you know where the museum is?',
    en: "Sorry, I'm not from around here.",
    wrong: ["Sorry, I'm not here people.", "I don't know, I'm foreign people."],
    tip: "I'm not from around here. / I'm new here. 是禮貌地說不熟這裡。"
  },
  {
    id: 'dir-12',
    cat: 'directions',
    zh: '問車資多少',
    en: "How much is the fare?",
    wrong: ['How much is the ticket money price?', 'Car money how much?'],
    tip: 'fare 是交通費用（車資、票價）；fee 比較常用在服務費、手續費。'
  },

  // ==================== ✈️ 機場飯店 ====================
  {
    id: 'trav-01',
    cat: 'travel',
    zh: '海關問來訪目的，說是觀光',
    ask: "What's the purpose of your visit?",
    en: "I'm here on vacation.",
    wrong: ['I come to play.', 'My purpose is visit.'],
    tip: "觀光可以說 on vacation / for sightseeing；出差是 on business。I come to play 聽起來很奇怪。"
  },
  {
    id: 'trav-02',
    cat: 'travel',
    zh: '海關問要待多久，說一週',
    ask: 'How long will you be staying?',
    en: "About a week.",
    wrong: ['I stay one week long time.', 'Seven days later.'],
    tip: '直接回答時間就好：About a week. / Ten days.'
  },
  {
    id: 'trav-03',
    cat: 'travel',
    zh: '辦理入住',
    en: "Hi, I'd like to check in. The reservation is under Cheng.",
    wrong: ['I want to live in here.', 'Check me in my room now.'],
    tip: 'check in / check out 是入住和退房；訂房名字一樣用 under。'
  },
  {
    id: 'trav-04',
    cat: 'travel',
    zh: '問早餐幾點供應',
    en: 'What time is breakfast served?',
    wrong: ['Breakfast is open what time?', 'When can eat breakfast?'],
    tip: 'served 是「供應」；也可以問 What time does breakfast start?'
  },
  {
    id: 'trav-05',
    cat: 'travel',
    zh: '房間冷氣壞了，跟櫃台反映',
    en: "Hi, the air conditioning in my room isn't working.",
    wrong: ['My room cold air is broken die.', 'Air condition no work.'],
    tip: "...isn't working 是說東西故障最自然的方式。"
  },
  {
    id: 'trav-06',
    cat: 'travel',
    zh: '問能不能寄放行李',
    en: 'Could I leave my luggage here until this afternoon?',
    wrong: ['Can I put my baggage here keep?', 'Luggage stay here OK?'],
    tip: 'leave my luggage / store my bags = 寄放行李。'
  },
  {
    id: 'trav-07',
    cat: 'travel',
    zh: '地勤問要靠窗還是走道',
    ask: 'Window or aisle?',
    en: 'Aisle, please.',
    wrong: ['Road side, please.', 'Walking way seat.'],
    tip: 'aisle 唸作 /aɪl/（s 不發音），是走道座位。'
  },
  {
    id: 'trav-08',
    cat: 'travel',
    zh: '問登機門在哪',
    en: 'Excuse me, where is Gate 23?',
    wrong: ['Where is door 23 to fly?', 'Plane door 23 where?'],
    tip: '登機門是 gate，登機證是 boarding pass。'
  },
  {
    id: 'trav-09',
    cat: 'travel',
    zh: '行李沒有出來，到服務台說明',
    en: "My suitcase didn't come out. I think it's lost.",
    wrong: ['My luggage is disappear.', 'I can\'t find my box.'],
    tip: '行李遺失找 baggage claim 旁的 lost baggage 櫃台；suitcase = 行李箱。'
  },
  {
    id: 'trav-10',
    cat: 'travel',
    zh: '問 Wi-Fi 密碼',
    en: "What's the Wi-Fi password?",
    wrong: ['Wi-Fi code is how many?', 'Tell me Wi-Fi number.'],
    tip: "What's the Wi-Fi password? 走到哪都用得到。"
  },
  {
    id: 'trav-11',
    cat: 'travel',
    zh: '想延後退房',
    en: 'Is it possible to get a late checkout?',
    wrong: ['Can I check out late later?', 'I want out room slow.'],
    tip: 'late checkout 是延後退房，有時要加價。Is it possible to...? 是很禮貌的請求句。'
  },
  {
    id: 'trav-12',
    cat: 'travel',
    zh: '請櫃台幫忙叫計程車',
    en: 'Could you call a taxi for me, please?',
    wrong: ['Please you call me taxi.', 'Help me shout a taxi.'],
    tip: 'call a taxi for me = 幫我叫車；call me a taxi 也可以（有個老笑話：OK, you\'re a taxi!）。'
  },

  // ==================== 💼 職場工作 ====================
  {
    id: 'work-01',
    cat: 'work',
    zh: '開會時想補充一點',
    en: "Can I add something here?",
    wrong: ['I want to add some words.', 'Wait, me say.'],
    tip: 'Can I add something? / If I could jump in... 是開會時插話的禮貌說法。'
  },
  {
    id: 'work-02',
    cat: 'work',
    zh: '請同事有空時幫忙看一下文件',
    en: 'Could you take a look at this when you have a moment?',
    wrong: ['You have time, look this.', 'Please see see my file.'],
    tip: 'take a look at = 看一下；when you have a moment 讓請求更客氣。'
  },
  {
    id: 'work-03',
    cat: 'work',
    zh: '主管問進度，說快完成了',
    ask: "How's the report coming along?",
    en: "It's almost done. I'll send it to you by the end of the day.",
    wrong: ['It is coming along with me.', 'Almost finish, maybe, I don\'t know.'],
    tip: "How's ... coming along? 是問進度；by the end of the day = 今天下班前。"
  },
  {
    id: 'work-04',
    cat: 'work',
    zh: '要請假一天',
    en: "I'd like to take Friday off, if that's OK.",
    wrong: ['I want to ask leave Friday.', 'Friday I no come.'],
    tip: 'take a day off = 請假一天；sick leave = 病假。「請假」不是 ask leave。'
  },
  {
    id: 'work-05',
    cat: 'work',
    zh: '沒聽懂，請對方解釋清楚一點',
    en: "Sorry, could you clarify what you mean by that?",
    wrong: ["I don't understand your meaning words.", 'What you say? Again.'],
    tip: 'clarify = 釐清。Could you elaborate? 則是請對方多說明一點。'
  },
  {
    id: 'work-06',
    cat: 'work',
    zh: '寄信後說附件請查收',
    en: "Please find the attached file.",
    wrong: ['Please check and receive.', 'The file is attaching you.'],
    tip: '「請查收」英文常寫 Please find attached... 或 I\'ve attached...；check and receive 是中式直譯。'
  },
  {
    id: 'work-07',
    cat: 'work',
    zh: '約時間開會',
    en: 'Are you free for a quick meeting tomorrow afternoon?',
    wrong: ['Tomorrow afternoon you are empty?', 'Do you have empty time meeting?'],
    tip: 'Are you free...? / Do you have time...? 問對方有沒有空；「有空」不是 empty。'
  },
  {
    id: 'work-08',
    cat: 'work',
    zh: '開會遲到，跟大家道歉',
    en: 'Sorry I\'m late. Did I miss anything?',
    wrong: ['Sorry I late. What you say before?', 'Sorry for my lateness to come.'],
    tip: 'Sorry I\'m late. 後面接 Did I miss anything? 很自然。'
  },
  {
    id: 'work-09',
    cat: 'work',
    zh: '同事問要不要幫忙，說可以',
    ask: 'Do you need a hand with that?',
    en: "That would be great, thanks!",
    wrong: ['Yes, give me your hand.', 'Yes, need hand.'],
    tip: 'need a hand = 需要幫忙。That would be great! 是接受幫忙的好回答。'
  },
  {
    id: 'work-10',
    cat: 'work',
    zh: '說這件事我晚點再回覆你',
    en: "Let me get back to you on that.",
    wrong: ['I return you later this thing.', 'Wait me answer you after.'],
    tip: 'get back to someone = 之後再回覆某人，職場超常用。'
  },
  {
    id: 'work-11',
    cat: 'work',
    zh: '下班時跟同事說明天見',
    en: "I'm heading out. See you tomorrow!",
    wrong: ['I\'m off work go home. Bye.', 'I finish. Tomorrow see.'],
    tip: "I'm heading out. / I'm off. 都是「我先走囉」。"
  },
  {
    id: 'work-12',
    cat: 'work',
    zh: '截止日太趕，問能不能延期',
    en: 'Would it be possible to push the deadline to next Monday?',
    wrong: ['Deadline can delay to Monday?', 'Please make the deadline more long.'],
    tip: 'push / extend the deadline = 延後期限；Would it be possible...? 讓請求更委婉。'
  },

  // ==================== 📞 電話預約 ====================
  {
    id: 'phone-01',
    cat: 'phone',
    zh: '打電話訂位：週六晚上七點四位',
    en: "Hi, I'd like to make a reservation for four at 7 p.m. on Saturday.",
    wrong: ['I want book four people Saturday seven.', 'Give me a table, Saturday, four.'],
    tip: 'make a reservation for + 人數 + at + 時間 + on + 日期，一句搞定。'
  },
  {
    id: 'phone-02',
    cat: 'phone',
    zh: '接電話時問是哪位',
    en: "May I ask who's calling?",
    wrong: ['Who are you?', 'You are who?'],
    tip: "May I ask who's calling? 是電話裡禮貌問對方身分；Who are you? 太直接。"
  },
  {
    id: 'phone-03',
    cat: 'phone',
    zh: '要找某人，說請 Mr. Lee 聽電話',
    en: 'Could I speak to Mr. Lee, please?',
    wrong: ['I find Mr. Lee.', 'Mr. Lee is there? Call him.'],
    tip: 'Could I speak to...? / Is ... available? 是找人的標準說法。'
  },
  {
    id: 'phone-04',
    cat: 'phone',
    zh: '對方不在，問要不要留言',
    ask: "I'm sorry, he's not in right now.",
    en: 'Could I leave a message?',
    wrong: ['Can I stay a message?', 'I give him words.'],
    tip: 'leave a message = 留言；對方也可能問 Can I take a message?'
  },
  {
    id: 'phone-05',
    cat: 'phone',
    zh: '收訊不好，請對方大聲一點',
    en: "Sorry, you're breaking up. Could you speak up a little?",
    wrong: ['Your voice is broken.', 'Big voice please!'],
    tip: "You're breaking up. = 你那邊斷斷續續；speak up = 說大聲一點。"
  },
  {
    id: 'phone-06',
    cat: 'phone',
    zh: '預約剪頭髮',
    en: "I'd like to book a haircut for tomorrow afternoon.",
    wrong: ['I want cut hair tomorrow appointment.', 'Tomorrow afternoon, my hair, OK?'],
    tip: 'book / make an appointment for... 預約服務都適用。'
  },
  {
    id: 'phone-07',
    cat: 'phone',
    zh: '想改約時間',
    en: 'I need to reschedule my appointment. Is Thursday available?',
    wrong: ['I want change my time to Thursday can?', 'Appointment move Thursday.'],
    tip: 'reschedule = 改期；cancel = 取消。'
  },
  {
    id: 'phone-08',
    cat: 'phone',
    zh: '請對方稍等一下',
    en: 'Could you hold on a second?',
    wrong: ['Please wait me a minute time.', 'Stop, wait.'],
    tip: 'hold on / hang on = 等一下（電話裡尤其常用）。'
  },
  {
    id: 'phone-09',
    cat: 'phone',
    zh: '請對方拼出名字',
    en: 'Could you spell that for me, please?',
    wrong: ['How to write your name?', 'Your name letters what?'],
    tip: 'Could you spell that? 確認名字、地址時很常用。'
  },
  {
    id: 'phone-10',
    cat: 'phone',
    zh: '打錯電話時道歉',
    en: 'Sorry, I think I have the wrong number.',
    wrong: ['Sorry, I call wrong people.', 'Sorry, your number is wrong.'],
    tip: 'I have the wrong number. 是打錯電話的固定說法。'
  },
  {
    id: 'phone-11',
    cat: 'phone',
    zh: '問營業時間',
    en: 'What are your opening hours?',
    wrong: ['When is your shop open and close time?', 'You open how many hours?'],
    tip: 'opening hours / business hours = 營業時間；也可問 What time do you close?'
  },
  {
    id: 'phone-12',
    cat: 'phone',
    zh: '電話結束，謝謝對方幫忙',
    en: 'Thanks for your help. Have a great day!',
    wrong: ['Thank you help me. Byebye day.', 'OK, finish, bye.'],
    tip: 'Have a great day! 是電話或服務結束時最常用的道別。'
  },

  // ==================== 💊 看醫生 ====================
  {
    id: 'health-01',
    cat: 'health',
    zh: '醫生問哪裡不舒服，說頭痛',
    ask: 'What seems to be the problem?',
    en: "I've had a headache since yesterday.",
    wrong: ['My head is pain from yesterday.', 'I head hurt yesterday start.'],
    tip: "I've had + 症狀 + since... 說明症狀持續多久。"
  },
  {
    id: 'health-02',
    cat: 'health',
    zh: '說自己喉嚨痛',
    en: 'I have a sore throat.',
    wrong: ['My throat is broken.', 'I am throat pain.'],
    tip: 'sore throat 喉嚨痛、runny nose 流鼻水、stuffy nose 鼻塞。'
  },
  {
    id: 'health-03',
    cat: 'health',
    zh: '說自己有點發燒',
    en: 'I think I have a slight fever.',
    wrong: ['I am a little hot sick.', 'My body is burning fever.'],
    tip: 'have a fever = 發燒；slight = 輕微的。'
  },
  {
    id: 'health-04',
    cat: 'health',
    zh: '在藥局問有沒有感冒藥',
    en: 'Do you have anything for a cold?',
    wrong: ['Give me cold medicine eat.', 'I want catch cold medicine.'],
    tip: 'Do you have anything for + 症狀? 在藥局很好用。'
  },
  {
    id: 'health-05',
    cat: 'health',
    zh: '問這個藥一天吃幾次',
    en: 'How often should I take this?',
    wrong: ['This medicine eat how many times?', 'How many time I drink this?'],
    tip: '吃藥用 take medicine，不是 eat medicine。'
  },
  {
    id: 'health-06',
    cat: 'health',
    zh: '說扭到腳踝',
    en: 'I twisted my ankle.',
    wrong: ['My foot is turned around.', 'I broke my foot a little.'],
    tip: 'twist / sprain my ankle = 扭到腳踝。'
  },
  {
    id: 'health-07',
    cat: 'health',
    zh: '預約看醫生',
    en: "I'd like to make an appointment to see a doctor.",
    wrong: ['I want to see doctor reserve.', 'Book me doctor.'],
    tip: 'make an appointment = 預約（看診、會面）。'
  },
  {
    id: 'health-08',
    cat: 'health',
    zh: '醫生問有沒有過敏，說對盤尼西林過敏',
    ask: 'Are you allergic to any medication?',
    en: "Yes, I'm allergic to penicillin.",
    wrong: ['Yes, penicillin is allergic me.', 'Yes, I have penicillin.'],
    tip: "I'm allergic to + 東西 一定要記熟，就醫時非常重要。"
  },
  {
    id: 'health-09',
    cat: 'health',
    zh: '說自己拉肚子',
    en: 'I have diarrhea.',
    wrong: ['My stomach is running.', 'I pull my belly.'],
    tip: 'diarrhea 拉肚子、stomachache 肚子痛、feel sick 想吐。'
  },
  {
    id: 'health-10',
    cat: 'health',
    zh: '說最近一直睡不好',
    en: "I haven't been sleeping well lately.",
    wrong: ['Recently my sleep is not good quality.', 'I sleep bad bad.'],
    tip: "I haven't been sleeping well. 用現在完成進行式，表示最近一直這樣。"
  },
  {
    id: 'health-11',
    cat: 'health',
    zh: '問需不需要請假休息',
    en: 'Should I stay home from work?',
    wrong: ['I need rest no work?', 'Should I take a holiday from my body?'],
    tip: 'stay home from work / school = 請假在家休息。'
  },
  {
    id: 'health-12',
    cat: 'health',
    zh: '問能不能開診斷證明',
    en: 'Could I get a doctor\'s note for work?',
    wrong: ['Give me sick paper for company.', 'I need a proof I am sick.'],
    tip: "doctor's note / medical certificate = 診斷證明或病假單。"
  },

  // ==================== 🆘 突發狀況 ====================
  {
    id: 'trouble-01',
    cat: 'trouble',
    zh: '錢包不見了',
    en: "I think I lost my wallet.",
    wrong: ['My wallet is losing.', 'My money bag is gone away.'],
    tip: 'I lost my... / I can\'t find my... 說東西不見；wallet 錢包、purse 女用皮包。'
  },
  {
    id: 'trouble-02',
    cat: 'trouble',
    zh: '請路人幫忙叫救護車',
    en: 'Please call an ambulance!',
    wrong: ['Please call a hospital car!', 'Help me call doctor car!'],
    tip: 'ambulance = 救護車。美國緊急電話 911、英國 999、台灣 119。'
  },
  {
    id: 'trouble-03',
    cat: 'trouble',
    zh: '手機沒電，問能不能借充電',
    en: 'My phone is dead. Could I charge it here?',
    wrong: ['My phone is die. Can I eat electric?', 'My phone no power, give me power.'],
    tip: "My phone is dead. = 手機沒電了；Do you have a charger I could borrow? 也很常用。"
  },
  {
    id: 'trouble-04',
    cat: 'trouble',
    zh: '被多收錢，客氣地指出',
    en: "Excuse me, I think I was charged twice for this.",
    wrong: ['You cheat my money!', 'You take two times money from me.'],
    tip: 'I was charged twice / overcharged 是說被多收錢；用 I think 開頭比較不衝。'
  },
  {
    id: 'trouble-05',
    cat: 'trouble',
    zh: '搭錯車，問怎麼回去',
    en: "I took the wrong train. How do I get back to Central Station?",
    wrong: ['I sit wrong train. How go back?', 'The train is wrong me.'],
    tip: 'take the wrong train/bus = 搭錯車；get back to = 回到。'
  },
  {
    id: 'trouble-06',
    cat: 'trouble',
    zh: '把鑰匙鎖在房間裡了',
    en: "I locked myself out of my room.",
    wrong: ['My key is inside lock me outside.', 'I closed the key in room.'],
    tip: 'lock myself out = 把自己鎖在門外，是固定說法。'
  },
  {
    id: 'trouble-07',
    cat: 'trouble',
    zh: '班機取消，問有沒有下一班',
    en: 'My flight was canceled. Can you put me on the next one?',
    wrong: ['My plane is cancel. Next one give me.', 'Flight no more. What I do?'],
    tip: 'put me on the next flight = 幫我換到下一班；be canceled 用被動式。'
  },
  {
    id: 'trouble-08',
    cat: 'trouble',
    zh: '找不到廁所，問人',
    en: 'Excuse me, where is the restroom?',
    wrong: ['Excuse me, where is WC toilet room?', 'I want to go to the hand wash room.'],
    tip: '美式 restroom / bathroom、英式 toilet / loo；公共場所問 restroom 最安全。'
  },
  {
    id: 'trouble-09',
    cat: 'trouble',
    zh: '有人插隊，客氣地提醒',
    en: "Excuse me, I think the line starts back there.",
    wrong: ['Hey! You cut! Go back!', 'You jump queue, not good.'],
    tip: 'cut in line = 插隊。用 the line starts back there 提醒，比較不會起衝突。'
  },
  {
    id: 'trouble-10',
    cat: 'trouble',
    zh: '聽不懂英文，請對方說慢一點',
    en: "Sorry, my English isn't very good. Could you speak a little slower?",
    wrong: ['My English is poor, you slow.', 'Speak slow slow please.'],
    tip: 'Could you speak a little slower? 是最實用的求救句，不用不好意思說！'
  },
  {
    id: 'trouble-11',
    cat: 'trouble',
    zh: '撞到人，道歉',
    en: "Oh, I'm so sorry! Are you OK?",
    wrong: ['Sorry, you OK no OK?', 'Excuse me, I hit you.'],
    tip: "I'm so sorry! Are you OK? 道歉加關心。Excuse me 是借過，不是道歉。"
  },
  {
    id: 'trouble-12',
    cat: 'trouble',
    zh: '問哪裡可以報警',
    en: 'Where is the nearest police station?',
    wrong: ['Where is police office near?', 'Police where?'],
    tip: 'police station = 警察局；也可以說 I need to report a theft.（我要報案，東西被偷）。'
  }
];

/** 全部題目（基礎 120 題 + 擴充包） */
export const ENGLISH_PHRASES: readonly EnglishPhrase[] = [
  ...BASE_PHRASES,
  ...ENGLISH_PHRASES_EXTRA,
  ...ENGLISH_PHRASES_MORE_1,
  ...ENGLISH_PHRASES_MORE_2
];

export function getEnglishPhrase(id: string): EnglishPhrase | undefined {
  return ENGLISH_PHRASES.find((p) => p.id === id);
}
