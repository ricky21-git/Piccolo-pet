import type { EnglishPhrase } from './englishPhrases';

/** 🗣️ 英文會話題庫擴充 2-1：超市採買、美髮美容、修繕維修、租車加油、旅行入境 */
export const ENGLISH_PHRASES_MORE_1: readonly EnglishPhrase[] = [
  // ==================== 🛒 超市採買 ====================
  {
    id: 'grocery-01',
    cat: 'grocery',
    zh: '問店員牛奶放在哪一區',
    ask: 'Can I help you find something?',
    en: 'Yes, which aisle is the milk in?',
    wrong: ['Yes, where milk is?', 'Yes, milk in which area I can find?'],
    tip: 'aisle（走道，s 不發音）是超市必備字，Which aisle is ... in? 是問商品位置最自然的說法；疑問句要有 be 動詞並倒裝。'
  },
  {
    id: 'grocery-02',
    cat: 'grocery',
    zh: '結帳時店員問要不要袋子，說自己有帶',
    ask: 'Do you need a bag?',
    en: "No thanks, I brought my own.",
    wrong: ['No, I have bring myself bag.', 'No bag, I self bring.'],
    tip: 'I brought my own (bag). 用 own 代替重複的名詞，簡潔又道地；bring 的過去式是 brought。'
  },
  {
    id: 'grocery-03',
    cat: 'grocery',
    zh: '問這個是不是有買一送一',
    en: 'Is this buy one, get one free?',
    wrong: ['This one buy one send one?', 'Is this buy one give you one?'],
    tip: '買一送一英文是 buy one, get one free（常寫成 BOGO），不要直翻成「送」send。'
  },
  {
    id: 'grocery-04',
    cat: 'grocery',
    zh: '請熟食櫃台切半磅火腿',
    ask: 'What can I get for you?',
    en: "Can I get half a pound of ham, please?",
    wrong: ['Give me ham half pound.', 'I want a half of pound ham cut.'],
    tip: '在美國熟食櫃台（deli counter）以磅計價，half a pound of ... 是固定說法；Can I get ..., please? 禮貌又自然。'
  },
  {
    id: 'grocery-05',
    cat: 'grocery',
    zh: '問這個酪梨熟了沒',
    en: 'Do you know if these avocados are ripe?',
    wrong: ['These avocado is cooked already?', 'Avocado finish growing or not?'],
    tip: '水果「熟了」用 ripe，cooked 是「煮熟」；不確定時用 Do you know if ... 開頭比較客氣。'
  },
  {
    id: 'grocery-06',
    cat: 'grocery',
    zh: '說貨架上的標價跟結帳金額不一樣',
    en: 'I think this rang up wrong. The shelf says $3.99.',
    wrong: ['Your price is lie, shelf write 3.99.', 'This price is not same the shelf say.'],
    tip: 'ring up 是「結帳刷出價格」，rang up wrong 表示刷錯價；用 I think 開頭語氣較委婉，不要指責店員說謊。'
  },
  {
    id: 'grocery-07',
    cat: 'grocery',
    zh: '問有沒有會員卡要刷',
    ask: 'Do you have a rewards card with us?',
    en: "No, I don't. Can I sign up for one?",
    wrong: ['No have. I can apply one card?', 'No, I don\'t. I want to join you.'],
    tip: 'rewards card / loyalty card 是超市會員卡，sign up for 是「註冊、申辦」；I want to join you 意思變成「我想加入你（一起做事）」。'
  },
  {
    id: 'grocery-08',
    cat: 'grocery',
    zh: '問這個商品什麼時候會補貨',
    en: 'Do you know when this will be back in stock?',
    wrong: ['When this thing will add more goods?', 'When you will fill again this?'],
    tip: 'back in stock = 重新到貨，out of stock = 缺貨；間接問句 Do you know when ... 後面要用直述句順序。'
  },
  {
    id: 'grocery-09',
    cat: 'grocery',
    zh: '店員問要現金還是刷卡，說用感應支付',
    ask: 'Cash or card?',
    en: "Card. Can I just tap it?",
    wrong: ['Card. I can touch touch it?', 'Card. Can I knock it?'],
    tip: '感應支付說 tap（輕觸）或 contactless，例如 Can I tap? / Do you take Apple Pay? 都很常用。'
  },
  {
    id: 'grocery-10',
    cat: 'grocery',
    zh: '問這個有效期限到什麼時候',
    en: "What's the expiration date on this?",
    wrong: ['This one dead day is when?', 'When this food is going to die?'],
    tip: '有效期限是 expiration date，包裝上常見 Best by / Use by；不要說食物 die。'
  },

  // ==================== 💇 美髮美容 ====================
  {
    id: 'salon-01',
    cat: 'salon',
    zh: '說只想修一下髮尾',
    ask: 'What are we doing today?',
    en: 'Just a trim, please. Maybe an inch off the ends.',
    wrong: ['Just cut a little the tail of hair.', 'Cut my hair end small small.'],
    tip: 'a trim 是「修一下」，an inch off 表示剪掉約一英吋（2.5 公分）；髮尾是 the ends，不是 tail。'
  },
  {
    id: 'salon-02',
    cat: 'salon',
    zh: '拿照片給設計師看想要的髮型',
    en: "I'd like something like this picture, please.",
    wrong: ['Please make me become this photo.', 'I want to be the picture person.'],
    tip: 'something like this 表示「像這樣的感覺」，給設計師保留彈性；make me become this photo 是中式直譯。'
  },
  {
    id: 'salon-03',
    cat: 'salon',
    zh: '請設計師兩側剪短一點、上面留長',
    en: 'Could you keep it short on the sides and longer on top?',
    wrong: ['Two sides cut short, the head top keep long.', 'Could you make sides short and up long?'],
    tip: 'short on the sides, longer on top 是男生剪髮最常講的句型；「上面」用 on top。'
  },
  {
    id: 'salon-04',
    cat: 'salon',
    zh: '設計師問水溫，說有點太燙',
    ask: 'How is the water temperature?',
    en: "It's a little too hot, actually.",
    wrong: ['It is a little hot dead.', 'Very burning, you want to cook me?'],
    tip: 'a little too hot 委婉表達「有點太燙」，結尾加 actually 讓語氣更柔和；不要用誇張或抱怨的語氣。'
  },
  {
    id: 'salon-05',
    cat: 'salon',
    zh: '想染髮，問染一次要多少錢',
    en: 'How much do you charge for a full color?',
    wrong: ['How much to dye my all hair?', 'Color whole head is how many money?'],
    tip: 'full color 是「全頭染」，highlights 是「挑染」；How much do you charge for ...? 是詢問服務價格的標準句型。'
  },
  {
    id: 'salon-06',
    cat: 'salon',
    zh: '說瀏海不要剪太短',
    en: "Please don't cut my bangs too short.",
    wrong: ['Please don\'t cut my sea of hair too short.', 'My front hair no short short.'],
    tip: '瀏海美式說 bangs，英式說 fringe；不要從「瀏海」直譯。'
  },
  {
    id: 'salon-07',
    cat: 'salon',
    zh: '設計師問要不要吹整，說不用了',
    ask: 'Would you like me to blow-dry and style it?',
    en: "No thanks, just a quick dry is fine.",
    wrong: ['No, I don\'t need your style.', 'No blow, just make dry.'],
    tip: 'just a quick dry is fine 表示「簡單吹乾就好」；I don\'t need your style 聽起來像嫌棄對方的手藝，不禮貌。'
  },
  {
    id: 'salon-08',
    cat: 'salon',
    zh: '預約美甲做凝膠指甲',
    en: "I'd like to book a gel manicure for Saturday.",
    wrong: ['I want to order a glue nail on Saturday.', 'Saturday I make jelly hand nail.'],
    tip: '凝膠指甲是 gel manicure（手）/ gel pedicure（腳）；預約用 book 或 make an appointment。'
  },
  {
    id: 'salon-09',
    cat: 'salon',
    zh: '剪完後說很喜歡這個髮型',
    ask: 'What do you think?',
    en: 'I love it! Thank you so much.',
    wrong: ['It is OK lah, not bad not bad.', 'I love it to die.'],
    tip: '剪完很滿意就直接說 I love it! 或 It looks great!；在美國通常會給設計師約 15–20% 的小費（tip）。'
  },
  {
    id: 'salon-10',
    cat: 'salon',
    zh: '說自己頭髮很容易毛躁',
    en: 'My hair gets frizzy really easily.',
    wrong: ['My hair is very angry easily.', 'My hair easy become hairy.'],
    tip: 'frizzy 是「毛躁」，常搭配 humid（潮濕）天氣；設計師可能會推薦 anti-frizz 產品。'
  },

  // ==================== 🔧 修繕維修 ====================
  {
    id: 'repair-01',
    cat: 'repair',
    zh: '打給水電師傅說馬桶堵住了',
    ask: "Hi, what seems to be the problem?",
    en: "My toilet is clogged and won't flush.",
    wrong: ['My toilet is blocking and can\'t wash.', 'My toilet is stuck, no water go down.'],
    tip: 'clogged 是「堵住」，flush 是「沖水」；won\'t flush 表示怎麼按都沖不下去。'
  },
  {
    id: 'repair-02',
    cat: 'repair',
    zh: '說家裡跳電了',
    en: 'The power keeps going out. I think the breaker tripped.',
    wrong: ['My house jumped electric.', 'The electricity is jumping away.'],
    tip: '跳電是 the breaker tripped（斷路器跳掉），停電是 power outage；不要直翻「跳」jump。'
  },
  {
    id: 'repair-03',
    cat: 'repair',
    zh: '問師傅修理大概要多少錢',
    en: 'Could you give me a rough estimate before you start?',
    wrong: ['Before you fix, tell me how much money first.', 'You start, then you guess the price.'],
    tip: 'estimate 是「估價」，a rough estimate 是「大概的估價」；先問清楚可避免事後糾紛。'
  },
  {
    id: 'repair-04',
    cat: 'repair',
    zh: '說洗衣機一直漏水',
    en: 'My washing machine is leaking water all over the floor.',
    wrong: ['My washing machine is peeing.', 'My washing machine water is escaping out.'],
    tip: 'leak 是「漏」，leaking all over the floor 表示漏得滿地都是；描述問題越具體，師傅越好判斷。'
  },
  {
    id: 'repair-05',
    cat: 'repair',
    zh: '師傅問什麼時候方便，約明天早上',
    ask: 'When would be a good time for us to come by?',
    en: 'Would tomorrow morning work for you?',
    wrong: ['Tomorrow morning you must come.', 'Tomorrow morning is work?'],
    tip: 'Would ... work for you? 是約時間最常用又客氣的說法；Tomorrow morning is work? 意思不通。'
  },
  {
    id: 'repair-06',
    cat: 'repair',
    zh: '請房東派人修壞掉的冷氣',
    en: 'The AC stopped working. Could you send someone to fix it?',
    wrong: ['The AC is dead. You go fix.', 'The air conditioner is not cold, you must repair now.'],
    tip: 'stopped working 是描述東西故障最萬用的說法；Could you send someone ...? 比命令句禮貌得多。'
  },
  {
    id: 'repair-07',
    cat: 'repair',
    zh: '把手機送修，說螢幕摔破了',
    ask: 'What happened to it?',
    en: 'I dropped it and the screen cracked.',
    wrong: ['It fell down and the screen is broken face.', 'I let it fall, the screen is flower.'],
    tip: 'cracked screen 是「螢幕裂了」，台灣說的「螢幕花了」也用 cracked 或 shattered（碎掉）。'
  },
  {
    id: 'repair-08',
    cat: 'repair',
    zh: '問修好大概要幾天',
    en: 'How long will it take to fix?',
    wrong: ['How many days you can repair finish?', 'When will it be fixing done?'],
    tip: 'How long will it take to ...? 是問所需時間的固定句型；repair finish 是中式說法。'
  },
  {
    id: 'repair-09',
    cat: 'repair',
    zh: '問這個還在保固期內嗎',
    en: 'Is this still under warranty?',
    wrong: ['This one still in the protect time?', 'Is this still have guarantee period inside?'],
    tip: '保固是 warranty，under warranty 表示「在保固期內」；out of warranty 就是過保。'
  },
  {
    id: 'repair-10',
    cat: 'repair',
    zh: '說電燈一直閃',
    en: 'The light in the hallway keeps flickering.',
    wrong: ['The light is blinking eyes.', 'The hallway lamp is dancing.'],
    tip: 'flicker 是燈光「閃爍不定」，keeps + V-ing 表示「一直、反覆」發生。'
  },

  // ==================== 🚗 租車加油 ====================
  {
    id: 'car-01',
    cat: 'car',
    zh: '在租車櫃台說已經預約了',
    ask: 'Hi, how can I help you?',
    en: 'Hi, I have a car reserved under Cheng.',
    wrong: ['Hi, I already booked one car, name Cheng.', 'I come to take my car, Cheng.'],
    tip: 'under + 姓名 表示「用某人名義預約」；在租車櫃台也常說 I\'m here to pick up a rental.'
  },
  {
    id: 'car-02',
    cat: 'car',
    zh: '問保險有沒有包含碰撞險',
    en: 'Does the insurance cover collision damage?',
    wrong: ['The insurance includes car crash or not?', 'If I hit, insurance pay me?'],
    tip: 'cover 是「（保險）給付、涵蓋」，collision damage waiver（CDW）是碰撞損害險，租車時常被問到。'
  },
  {
    id: 'car-03',
    cat: 'car',
    zh: '問還車時油要加滿嗎',
    en: 'Do I need to return it with a full tank?',
    wrong: ['When I give back, oil must be full?', 'I return car, the oil full or empty?'],
    tip: 'a full tank 是「滿油」，美國加油說 gas，不是 oil（oil 是機油）。'
  },
  {
    id: 'car-04',
    cat: 'car',
    zh: '問加油站這台要加哪一種油',
    en: 'Does this car take regular or premium?',
    wrong: ['This car eats which oil?', 'This car drink 95 or 98?'],
    tip: '美國汽油分 regular（一般）、mid-grade、premium（高級）；take 在這裡是「使用」，不要說車子 eat 油。'
  },
  {
    id: 'car-05',
    cat: 'car',
    zh: '在加油站跟店員說要加 30 元的油',
    ask: 'What pump are you on?',
    en: '$30 on pump four, please.',
    wrong: ['Pump four, please add 30 dollar oil.', 'Four, thirty money gas.'],
    tip: '美國很多加油站要先付款，標準說法是「金額 + on pump + 號碼」；pump 是加油機。'
  },
  {
    id: 'car-06',
    cat: 'car',
    zh: '問這裡可以停車嗎',
    en: 'Excuse me, am I allowed to park here?',
    wrong: ['Excuse me, here can stop car?', 'Excuse me, this place I park OK OK?'],
    tip: '停車用 park，不是 stop car；am I allowed to ...? 是確認規定的常用說法。'
  },
  {
    id: 'car-07',
    cat: 'car',
    zh: '說車子發不動了',
    en: "My car won't start. I think the battery is dead.",
    wrong: ['My car can\'t move start.', 'My car is not willing to go.'],
    tip: "won't start 是「發不動」，the battery is dead 是「電瓶沒電」；必要時說 I need a jump（需要接電）。"
  },
  {
    id: 'car-08',
    cat: 'car',
    zh: '說輪胎爆胎了',
    en: 'I have a flat tire. Is there roadside assistance?',
    wrong: ['My tire exploded die.', 'My wheel is no wind.'],
    tip: '爆胎、沒氣都說 flat tire；roadside assistance 是租車公司提供的道路救援服務。'
  },
  {
    id: 'car-09',
    cat: 'car',
    zh: '問可以在別的地點還車嗎',
    en: 'Can I drop the car off at a different location?',
    wrong: ['Can I throw the car in other place?', 'I can return car another station?'],
    tip: 'drop off 是「歸還、放下」，甲地租乙地還叫 one-way rental，通常會加收費用。'
  },
  {
    id: 'car-10',
    cat: 'car',
    zh: '店員要求看駕照，說有國際駕照',
    ask: "Can I see your driver's license?",
    en: "Sure. Here's my international driving permit, too.",
    wrong: ['Sure. I have the world driving card.', 'OK, my license is international one, take.'],
    tip: "國際駕照正式名稱是 international driving permit（IDP），出示時要連同台灣駕照一起給；Here's ... 是遞東西時的自然說法。"
  },

  // ==================== 🛂 旅行入境 ====================
  {
    id: 'immigration-01',
    cat: 'immigration',
    zh: '海關問住哪裡，說住市區的飯店',
    ask: 'Where will you be staying?',
    en: "At the Hilton downtown. Here's the booking confirmation.",
    wrong: ['I live in Hilton downtown forever.', 'I am staying Hilton hotel inside.'],
    tip: '回答住宿地點用 At + 飯店名；入境時備好訂房確認（booking confirmation）最省事，不要用 live（聽起來像長住）。'
  },
  {
    id: 'immigration-02',
    cat: 'immigration',
    zh: '海關問有沒有東西要申報，說沒有',
    ask: 'Do you have anything to declare?',
    en: 'No, nothing to declare.',
    wrong: ['No, I have nothing to say.', 'No declare, nothing nothing.'],
    tip: 'declare 是「（向海關）申報」；I have nothing to say 意思是「我無話可說」，答非所問。'
  },
  {
    id: 'immigration-03',
    cat: 'immigration',
    zh: '說是來出差參加研討會的',
    ask: 'What brings you here?',
    en: "I'm here on business for a conference.",
    wrong: ['I come here to make business meeting.', 'I am doing a business trip to the meeting.'],
    tip: 'on business 是「出差」，on vacation 是「度假」；What brings you here? 就是問來訪目的。'
  },
  {
    id: 'immigration-04',
    cat: 'immigration',
    zh: '問轉機要往哪裡走',
    en: 'Excuse me, where do I go for connecting flights?',
    wrong: ['Excuse me, where I change airplane?', 'Excuse me, I turn machine, go where?'],
    tip: '轉機是 connecting flight 或 transfer，機場指標常寫 Connections / Transfers；「轉機」不要直翻 turn machine。'
  },
  {
    id: 'immigration-05',
    cat: 'immigration',
    zh: '說行李箱在運送中被摔壞了',
    en: 'My suitcase was damaged during the flight. Where do I report it?',
    wrong: ['My luggage is hurt by the airplane.', 'My suitcase broken, who will pay me money?'],
    tip: '行李損壞向 baggage service office 報告，damaged 是「損壞」；先問在哪裡申報比直接要求賠錢得體。'
  },
  {
    id: 'immigration-06',
    cat: 'immigration',
    zh: '海關問帶了什麼食物，說只有一些零食',
    ask: 'Are you bringing in any food?',
    en: 'Just some packaged snacks. No meat or fruit.',
    wrong: ['Just some eat-eat small food.', 'Only some snack, no any meat or fruits inside.'],
    tip: 'packaged snacks 是「有包裝的零食」；多數國家禁止攜帶肉類與新鮮水果入境，主動說明可以減少盤查。'
  },
  {
    id: 'immigration-07',
    cat: 'immigration',
    zh: '問行李轉盤在哪裡',
    en: 'Which carousel is the baggage from flight BR12 on?',
    wrong: ['Where my luggage turn around place?', 'BR12 bags go to which circle?'],
    tip: '行李轉盤是 baggage carousel，通常螢幕會依航班號顯示轉盤號碼。'
  },
  {
    id: 'immigration-08',
    cat: 'immigration',
    zh: '海關問有沒有回程機票，說有',
    ask: 'Do you have a return ticket?',
    en: "Yes, I fly back on the 20th. Here's my itinerary.",
    wrong: ['Yes, I have the back ticket.', 'Yes, the 20th I go home already.'],
    tip: '回程機票是 return ticket，itinerary 是「行程表、電子機票資訊」；I fly back on ... 用現在式表示已排定的行程。'
  },
  {
    id: 'immigration-09',
    cat: 'immigration',
    zh: '問我需要辦簽證嗎',
    en: 'Do I need a visa to visit as a Taiwanese citizen?',
    wrong: ['Taiwan people need to do visa?', 'I am Taiwanese, must I make visa?'],
    tip: 'need a visa 即可，不必說 do / make a visa；as a Taiwanese citizen 說明自己的國籍身分。'
  },
  {
    id: 'immigration-10',
    cat: 'immigration',
    zh: '說聽不太懂，請海關人員說慢一點',
    ask: 'Have you ever been refused entry to any country?',
    en: "Sorry, could you repeat the question more slowly?",
    wrong: ['What? Say again.', 'I no understand your English.'],
    tip: '面對海關聽不懂時，誠實請對方慢慢重複比亂答安全；What? Say again. 太衝，聽起來不禮貌。'
  }
];
