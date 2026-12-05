/**
 * 💬 連續對話題庫：同一個情境連續 4 回合，像真的在跟人對話。
 * 每回合：對方先說（they），玩家從三個選項選出最自然的回應（you 為正解，wrong 為兩個干擾選項）。
 */
export interface EnglishDialogueTurn {
  /** 對方說的話（會唸出來） */
  they: string;
  /** 自然的回應（正解） */
  you: string;
  /** 兩個干擾選項：中式英文、文法錯、答非所問或語氣不對 */
  wrong: [string, string];
  /** 正解的中文意思 */
  zh: string;
  /** 作答後的小技巧（繁體中文） */
  tip: string;
}

export interface EnglishDialogue {
  id: string;
  emoji: string;
  /** 情境標題（繁體中文，例如「咖啡廳點餐」） */
  title: string;
  /** 情境說明（繁體中文一句話，例如「你在咖啡廳櫃檯點一杯拿鐵外帶」） */
  scene: string;
  turns: EnglishDialogueTurn[];
}

export const ENGLISH_DIALOGUES: readonly EnglishDialogue[] = [
  {
    id: 'dlg-01',
    emoji: '☕',
    title: '咖啡廳點餐外帶',
    scene: '你在咖啡廳櫃檯點一杯拿鐵外帶。',
    turns: [
      {
        they: 'Hi there! What can I get for you today?',
        you: 'Can I get a medium latte to go, please?',
        wrong: ['I want one latte, middle, take away go.', 'Give me coffee.'],
        zh: '可以給我一杯中杯拿鐵外帶嗎？',
        tip: 'to go 是美式「外帶」，英式說 takeaway；Can I get...? 是點餐最自然的開頭。'
      },
      {
        they: 'Sure. Would you like whole milk, or a milk alternative?',
        you: 'Oat milk, please.',
        wrong: ['Yes, I would like.', 'Milk is cow, okay.'],
        zh: '請用燕麥奶。',
        tip: '被問 A 還是 B 時，直接說選項 + please 就很自然；oat milk 是燕麥奶。'
      },
      {
        they: 'Got it. Can I get a name for the order?',
        you: "Sure, it's Amy.",
        wrong: ['My name call Amy.', 'Why you need my name?'],
        zh: '好的，我叫 Amy。',
        tip: "報名字用 It's + 名字 即可；中文「我叫」不要直譯成 my name call。"
      },
      {
        they: "That'll be five fifty. Will that be cash or card?",
        you: 'Card, please. Here you go.',
        wrong: ['I pay by the card machine me.', 'Money is five fifty, yes.'],
        zh: '刷卡，謝謝。給你。',
        tip: 'Here you go 是遞東西給對方時的口語；付款方式直接回 Card / Cash, please。'
      }
    ]
  },
  {
    id: 'dlg-02',
    emoji: '🍽️',
    title: '餐廳入座到點菜',
    scene: '你走進一家餐廳，從帶位一路到點餐。',
    turns: [
      {
        they: 'Good evening! How many in your party?',
        you: 'Just two, please.',
        wrong: ['We are two peoples.', 'I am party tonight.'],
        zh: '兩位，謝謝。',
        tip: 'party 在這裡是「同行的一群人」；回答人數說 Just two / A table for two 即可。'
      },
      {
        they: 'Right this way. Can I start you off with something to drink?',
        you: 'Could we get two iced teas, please?',
        wrong: ['Start drink, iced tea two.', 'No, we eat now, hurry.'],
        zh: '可以給我們兩杯冰紅茶嗎？',
        tip: 'start you off with 是服務生問「先來點什麼」；點兩杯直接說 two iced teas。'
      },
      {
        they: 'Are you ready to order, or do you need a few more minutes?',
        you: 'Could we have a few more minutes, please?',
        wrong: ['Ready not yet, wait wait.', 'I am minutes.'],
        zh: '可以再給我們幾分鐘嗎？',
        tip: '還沒決定時說 Could we have a few more minutes? 很有禮貌，比直接說 Wait 好很多。'
      },
      {
        they: 'Okay, what can I get for you?',
        you: "I'll have the grilled chicken, and she'll have the salmon.",
        wrong: ['I eat chicken grill, she fish.', 'Bring all food fast.'],
        zh: '我要烤雞，她要鮭魚。',
        tip: "I'll have... 是點菜最常用的句型；幫別人點就說 she'll / he'll have...。"
      }
    ]
  },
  {
    id: 'dlg-03',
    emoji: '🏨',
    title: '飯店入住',
    scene: '你抵達飯店櫃檯辦理入住。',
    turns: [
      {
        they: 'Welcome! Are you checking in?',
        you: 'Yes, I have a reservation under Chen.',
        wrong: ['Yes, I check in the room go.', 'No, I am welcome.'],
        zh: '是的，我用陳這個姓氏訂了房。',
        tip: 'a reservation under + 姓名 表示「用某名字訂的」；under 這個介係詞很關鍵。'
      },
      {
        they: 'Great. May I see your passport and a credit card, please?',
        you: 'Sure, here you are.',
        wrong: ['Passport is mine, you see.', 'Why? I already pay.'],
        zh: '好的，給你。',
        tip: 'Here you are 和 Here you go 一樣，是遞東西時的禮貌說法。'
      },
      {
        they: "You're in room 512. Breakfast is served from seven to ten.",
        you: 'Great. Where is breakfast served?',
        wrong: ['Breakfast I eat seven ten okay.', 'Room 512 is number.'],
        zh: '太好了。早餐在哪裡用餐？',
        tip: '想問地點直接用 Where is...? 開頭；served 是「供應（餐點）」的意思。'
      },
      {
        they: "It's on the second floor. Is there anything else I can help with?",
        you: 'Could I get a late checkout tomorrow?',
        wrong: ['I want check out late late.', 'Second floor is high.'],
        zh: '明天可以延遲退房嗎？',
        tip: 'late checkout 是「延遲退房」，飯店常用語；用 Could I get...? 提出請求很得體。'
      }
    ]
  },
  {
    id: 'dlg-04',
    emoji: '✈️',
    title: '機場報到托運',
    scene: '你在航空公司櫃檯報到並托運行李。',
    turns: [
      {
        they: 'Good morning. Where are you flying to today?',
        you: "I'm flying to Tokyo.",
        wrong: ['I fly go Tokyo today morning.', 'Good morning is today.'],
        zh: '我要飛東京。',
        tip: "I'm flying to + 地點 是報到時最直接的回答；不用加 go。"
      },
      {
        they: 'Do you have any bags to check?',
        you: 'Yes, just this one suitcase.',
        wrong: ['I check my bag, it is fine, thank.', 'Bag? No, I have money.'],
        zh: '有，只有這一個行李箱。',
        tip: 'check a bag 是「托運行李」，不是「檢查」；隨身行李叫 carry-on。'
      },
      {
        they: 'Would you prefer a window or an aisle seat?',
        you: 'An aisle seat, if possible.',
        wrong: ['I sit the road side.', 'Seat is good, yes.'],
        zh: '可以的話，我要靠走道的位子。',
        tip: 'window seat 靠窗、aisle seat 靠走道（aisle 的 s 不發音）；if possible 讓語氣更客氣。'
      },
      {
        they: "Here's your boarding pass. Boarding starts at 9:40 at gate 23.",
        you: 'Thank you. Which way is gate 23?',
        wrong: ['Gate 23 where is it go?', 'Boarding pass I no want.'],
        zh: '謝謝。23 號登機門往哪邊走？',
        tip: 'Which way is...? 用來問方向很自然；boarding pass 是登機證。'
      }
    ]
  },
  {
    id: 'dlg-05',
    emoji: '🚇',
    title: '問路到捷運站',
    scene: '你在街上向路人問最近的捷運站怎麼走。',
    turns: [
      {
        they: 'Hi, you look a little lost. Can I help?',
        you: 'Yes, please. How do I get to the nearest subway station?',
        wrong: ['Yes, I am lost person.', 'Subway station where? Tell.'],
        zh: '好的，麻煩你。最近的地鐵站怎麼走？',
        tip: 'How do I get to...? 是問路最好用的句型；the nearest 表示「最近的」。'
      },
      {
        they: 'Go straight two blocks, then turn left at the bank.',
        you: 'Two blocks, then left at the bank. Got it.',
        wrong: ['Straight is go, left is bank.', 'I no like bank.'],
        zh: '直走兩個路口，在銀行左轉。了解。',
        tip: '重複一次對方的指示是確認聽懂的好方法；Got it 表示「懂了」。'
      },
      {
        they: "You'll see the entrance right next to a convenience store.",
        you: 'Is it within walking distance?',
        wrong: ['Can walk or no can walk?', 'Convenience store I buy water.'],
        zh: '走路到得了嗎？',
        tip: 'within walking distance 是「走路就能到的距離」，比 Can walk? 自然很多。'
      },
      {
        they: "Oh, yeah. It's only about five minutes from here.",
        you: 'Perfect. Thanks so much for your help!',
        wrong: ['Okay, bye bye, no thank.', 'Five minutes is too fast.'],
        zh: '太好了。非常謝謝你的幫忙！',
        tip: 'Thanks so much for your help 是道謝的萬用句，被幫忙後一定要說。'
      }
    ]
  },
  {
    id: 'dlg-06',
    emoji: '🩺',
    title: '看醫生描述症狀',
    scene: '你身體不舒服，在診間向醫生描述症狀。',
    turns: [
      {
        they: 'Hello, what seems to be the problem today?',
        you: "I've had a sore throat and a fever since yesterday.",
        wrong: ['My throat is pain and body hot.', 'Problem is no problem.'],
        zh: '我從昨天開始喉嚨痛又發燒。',
        tip: "sore throat 是喉嚨痛、have a fever 是發燒；持續的症狀用 I've had... since...。"
      },
      {
        they: 'I see. Do you have a cough or a runny nose?',
        you: 'A bit of a cough, but no runny nose.',
        wrong: ['My nose is running away.', 'Yes no, cough nose.'],
        zh: '有一點咳嗽，但沒有流鼻水。',
        tip: 'runny nose 是流鼻水；a bit of a cough 表示「有點咳」，比 a little cough 更道地。'
      },
      {
        they: 'Are you allergic to any medication?',
        you: "Yes, I'm allergic to penicillin.",
        wrong: ['I am allergy medicine, penicillin.', 'Medication is very expensive.'],
        zh: '有，我對盤尼西林過敏。',
        tip: 'be allergic to + 東西 是「對…過敏」；名詞是 allergy，形容詞是 allergic。'
      },
      {
        they: "Okay. I'll prescribe something. Take it twice a day after meals.",
        you: 'Twice a day after meals. How long should I take it?',
        wrong: ['I eat medicine two time every eat.', "No, I don't like take it."],
        zh: '一天兩次飯後吃。要吃多久呢？',
        tip: 'How long should I take it? 是問療程長短；吃藥英文用 take medicine，不是 eat。'
      }
    ]
  },
  {
    id: 'dlg-07',
    emoji: '👕',
    title: '服飾店試穿換尺寸',
    scene: '你在服飾店想試穿一件襯衫並換尺寸。',
    turns: [
      {
        they: 'Hi! Are you looking for anything in particular?',
        you: 'Yes, could I try this shirt on?',
        wrong: ['I want try wear this clothes.', 'No, I look you.'],
        zh: '有，我可以試穿這件襯衫嗎？',
        tip: 'try on 是「試穿」，代名詞放中間：try it on；fitting room 是試衣間。'
      },
      {
        they: 'Of course. The fitting rooms are over there. How does it fit?',
        you: "It's a little tight. Do you have it in a large?",
        wrong: ['Too small me, give big.', 'It fits on the fitting room.'],
        zh: '有點緊。這件有 L 號嗎？',
        tip: 'Do you have it in + 尺寸/顏色? 是問有沒有別的尺寸或顏色的標準說法。'
      },
      {
        they: 'Let me check. Here you go, this one is a large.',
        you: 'Thanks. This one fits perfectly.',
        wrong: ['This one is perfect fitting me very.', 'Large is a size, yes.'],
        zh: '謝謝。這件剛剛好。',
        tip: 'fit 是「尺寸合身」；fits perfectly 就是「完全合身」。'
      },
      {
        they: 'Great! Would you like to take it?',
        you: "Yes, I'll take it.",
        wrong: ['Yes, you take it.', 'I take it to go away.'],
        zh: '好，我要買這件。',
        tip: "I'll take it 在購物時表示「我要買」，是決定購買時最常說的一句。"
      }
    ]
  },
  {
    id: 'dlg-08',
    emoji: '🤝',
    title: '第一次見面寒暄認識',
    scene: '你在朋友的聚會上第一次認識新朋友。',
    turns: [
      {
        they: "Hi, I don't think we've met. I'm Jake.",
        you: "Hi Jake, I'm Lisa. Nice to meet you.",
        wrong: ['Yes, we no meet before.', 'Hello, you are Jake, I know.'],
        zh: '嗨 Jake，我是 Lisa，很高興認識你。',
        tip: '第一次見面先報名字再說 Nice to meet you，是最標準的寒暄方式。'
      },
      {
        they: 'Nice to meet you too. So how do you know Tom?',
        you: 'We used to work together.',
        wrong: ['I know Tom by my eyes.', 'Tom is a good name.'],
        zh: '我們以前是同事。',
        tip: 'How do you know...? 是問「你們怎麼認識的」；used to 表示「以前曾經」。'
      },
      {
        they: 'Oh, cool. What do you do now?',
        you: "I'm a nurse at a hospital downtown.",
        wrong: ['Now I do talking with you.', 'My work is doing nurse.'],
        zh: '我在市區一家醫院當護理師。',
        tip: "What do you do? 是在問職業，不是問「你正在做什麼」；回答用 I'm a... 即可。"
      },
      {
        they: 'That sounds busy! What do you like to do in your free time?',
        you: 'I love hiking. How about you?',
        wrong: ['My free time is no time.', 'I like do hiking very much much.'],
        zh: '我很喜歡爬山。你呢？',
        tip: '回答完記得用 How about you? 把話題丟回去，對話才聊得下去。'
      }
    ]
  },
  {
    id: 'dlg-09',
    emoji: '📅',
    title: '跟同事約開會時間',
    scene: '同事想找你約時間開會討論專案。',
    turns: [
      {
        they: 'Hey, do you have time this week to go over the project?',
        you: 'Sure. When works for you?',
        wrong: ['Time? I have watch.', 'Project go over, okay when.'],
        zh: '好啊，你什麼時候方便？',
        tip: 'go over 是「檢視、討論」；When works for you? 是約時間最自然的問法。'
      },
      {
        they: 'How about Wednesday at two?',
        you: "I'm afraid I have a call then. Could we do three instead?",
        wrong: ['Wednesday two I am not free, you change.', 'Two is a number.'],
        zh: '那時我恐怕有電話會議。改成三點可以嗎？',
        tip: "I'm afraid... 可以委婉地拒絕；Could we do... instead? 提出替代時間很得體。"
      },
      {
        they: 'Three works. Should we meet in person or online?',
        you: "Let's just do it online. I'll send you a link.",
        wrong: ['In person online, both.', 'I meet you my person.'],
        zh: '我們就線上開吧，我會寄連結給你。',
        tip: "Let's just do it online 簡單決定形式；in person 是「面對面」。"
      },
      {
        they: 'Sounds good. Should I prepare anything?',
        you: 'Could you bring the latest sales numbers?',
        wrong: ['Prepare you, yes, everything.', 'No, you are not good.'],
        zh: '可以請你帶最新的銷售數字嗎？',
        tip: 'Could you bring...? 是禮貌請同事準備資料的句型；latest 是「最新的」。'
      }
    ]
  },
  {
    id: 'dlg-10',
    emoji: '📞',
    title: '打電話預約餐廳',
    scene: '你打電話到餐廳訂週六晚上的位子。',
    turns: [
      {
        they: 'Thank you for calling Bella Cucina. How can I help you?',
        you: "Hi, I'd like to make a reservation for Saturday night.",
        wrong: ['I want book table, Saturday, night time.', 'You help me nothing.'],
        zh: '你好，我想訂週六晚上的位子。',
        tip: "make a reservation 是「訂位」；I'd like to... 比 I want... 更有禮貌。"
      },
      {
        they: 'Sure. For how many people, and what time?',
        you: 'Four people at seven, please.',
        wrong: ['People four, time seven clock.', 'Many people, many time.'],
        zh: '四位，七點，謝謝。',
        tip: '人數和時間可以一句講完：數字 + people at + 時間。'
      },
      {
        they: "I'm sorry, seven is fully booked. Would seven thirty work?",
        you: 'Seven thirty is fine.',
        wrong: ['Seven thirty is work.', 'Why seven is full? Not fair.'],
        zh: '七點半可以。',
        tip: 'fully booked 是「訂滿了」；接受對方提議說 ...is fine / ...works 都很自然。'
      },
      {
        they: 'Great. Could I get a name and phone number?',
        you: "It's Wang, and my number is 0912-345-678.",
        wrong: ['My name is call Wang, phone is have.', 'No, it is secret.'],
        zh: '我姓王，電話是 0912-345-678。',
        tip: "電話訂位常被問 name and number，用 It's + 姓氏 回答即可。"
      }
    ]
  },
  {
    id: 'dlg-11',
    emoji: '🧾',
    title: '退貨退款',
    scene: '你回到店裡想把有問題的耳機退貨退款。',
    turns: [
      {
        they: 'Hi, how can I help you today?',
        you: "I'd like to return these headphones.",
        wrong: ['I want give back this, money back me.', 'Headphones are music.'],
        zh: '我想退這副耳機。',
        tip: "return 在購物時是「退貨」；I'd like to return... 是開口退貨的標準句。"
      },
      {
        they: 'Sure. Is there something wrong with them?',
        you: "The left side doesn't work.",
        wrong: ['Left side is not working itself go.', 'Wrong is you.'],
        zh: '左邊沒有聲音。',
        tip: "doesn't work 是「壞了、不能用」，描述產品故障很好用。"
      },
      {
        they: 'Do you have the receipt with you?',
        you: 'Yes, here it is.',
        wrong: ['Receipt? I receive it.', 'Yes, I have, but no give.'],
        zh: '有，在這裡。',
        tip: 'receipt 是收據（p 不發音）；Here it is 是拿出東西時的口語。'
      },
      {
        they: 'Would you like an exchange or a refund?',
        you: "I'd prefer a refund, please.",
        wrong: ['Refund exchange, I want money.', 'Exchange is change money.'],
        zh: '我比較想要退款，謝謝。',
        tip: "exchange 是換貨、refund 是退款；I'd prefer... 表達偏好很客氣。"
      }
    ]
  },
  {
    id: 'dlg-12',
    emoji: '🏠',
    title: '租屋看房問房東',
    scene: '你去看一間出租公寓，向房東詢問細節。',
    turns: [
      {
        they: 'Come on in! This is the living room. What do you think?',
        you: "It's really bright. How much is the rent?",
        wrong: ['Living room is living. Money how?', 'I think you think.'],
        zh: '採光很好。租金多少？',
        tip: 'rent 是租金；先稱讚一句再問價格，聊起來比較自然。'
      },
      {
        they: "It's twelve hundred a month, utilities not included.",
        you: 'About how much are utilities usually?',
        wrong: ['Utilities is what thing?', 'Twelve hundred is cheap, I give you ten.'],
        zh: '水電費通常大概多少？',
        tip: 'utilities 是水電瓦斯等公用事業費；not included 表示「不含」。'
      },
      {
        they: 'Around a hundred dollars. The lease is one year minimum.',
        you: 'Is a security deposit required?',
        wrong: ['Lease is one year, I am lease.', 'Deposit I put money in bank.'],
        zh: '需要付押金嗎？',
        tip: 'lease 是租約；security deposit 是押金，簽約前一定要問清楚。'
      },
      {
        they: "Yes, one month's rent. Any other questions?",
        you: 'Are pets allowed? I have a small dog.',
        wrong: ['Pet can live or no can?', 'My dog is question.'],
        zh: '可以養寵物嗎？我有一隻小狗。',
        tip: 'Are pets allowed? 是問「可以養寵物嗎」的標準說法；allowed 表示「被允許」。'
      }
    ]
  },
  {
    id: 'dlg-13',
    emoji: '🛒',
    title: '超市結帳',
    scene: '你在超市收銀台結帳。',
    turns: [
      {
        they: 'Hi! Did you find everything okay?',
        you: 'Yes, thanks. Actually, where can I find batteries?',
        wrong: ['Everything I find, okay find.', 'No, you hide everything.'],
        zh: '有，謝謝。對了，電池在哪裡？',
        tip: 'Did you find everything okay? 是收銀員的客套問候；Actually 可以順勢補問問題。'
      },
      {
        they: "They're right here by the register. Do you need a bag?",
        you: "Yes, please. I'll take one.",
        wrong: ['Bag yes, need need.', 'I am not a bag.'],
        zh: '要，麻煩給我一個。',
        tip: "register 是收銀機；I'll take one 就是「我要一個」。"
      },
      {
        they: 'Do you have a store membership card?',
        you: "No, I don't. Is it free to sign up?",
        wrong: ['Card member no have me.', 'Membership is a card, yes.'],
        zh: '沒有。辦會員要錢嗎？',
        tip: 'sign up 是「註冊、辦理」；Is it free to...? 問「…是免費的嗎」。'
      },
      {
        they: "Yes, it's free! Your total comes to $23.50.",
        you: 'Can I pay with Apple Pay?',
        wrong: ['I pay you Apple.', 'Total is too much, cheaper.'],
        zh: '可以用 Apple Pay 付款嗎？',
        tip: 'pay with + 付款方式 是問付款方式的說法；total comes to... 是「總共…元」。'
      }
    ]
  },
  {
    id: 'dlg-14',
    emoji: '🚕',
    title: '搭計程車到目的地',
    scene: '你搭上計程車，前往市中心的飯店。',
    turns: [
      {
        they: 'Hi there. Where to?',
        you: 'The Grand Hotel on Main Street, please.',
        wrong: ['I go to hotel, grand one, drive.', 'Where to? You tell me.'],
        zh: '麻煩到緬因街的 Grand Hotel。',
        tip: 'Where to? 是司機問「去哪裡」；直接說地點 + please 就可以。'
      },
      {
        they: 'Sure thing. Traffic is pretty heavy right now, though.',
        you: 'About how long will it take?',
        wrong: ['Traffic heavy, how many time?', 'Heavy? The car is heavy.'],
        zh: '大概要多久？',
        tip: 'heavy traffic 是「塞車」；問時間用 How long will it take?，不要說 how many time。'
      },
      {
        they: 'Maybe twenty minutes. Is the AC okay for you?',
        you: "Could you turn it down a little? It's a bit cold.",
        wrong: ['AC is cold, close close.', 'AC is okay, you are not okay.'],
        zh: '可以稍微調小一點嗎？有點冷。',
        tip: 'turn it down 是「調小」，turn it up 是「調大」；a bit 讓語氣更柔和。'
      },
      {
        they: "Here we are. That'll be eighteen dollars.",
        you: "Here's twenty. Keep the change.",
        wrong: ['Change keep you, twenty here.', 'Eighteen? I pay ten.'],
        zh: '這是二十元，不用找了。',
        tip: 'Keep the change 是「不用找零」，在國外搭計程車時常當作小費。'
      }
    ]
  }
];
