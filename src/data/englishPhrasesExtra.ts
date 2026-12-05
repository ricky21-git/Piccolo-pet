import type { EnglishPhrase } from './englishPhrases';

/**
 * 🗣️ 英文會話題庫・擴充包
 * - 基礎情境：租屋生活、銀行郵局、運動健身
 * - 進階會話：閒聊接話、委婉拒絕、抱怨客訴、商務書信（語氣與用字更講究）
 */
export const ENGLISH_PHRASES_EXTRA: readonly EnglishPhrase[] = [
  // ==================== 🏠 租屋生活 ====================
  {
    id: 'house-01',
    cat: 'housing',
    zh: '問房租有沒有包水電',
    en: 'Are utilities included in the rent?',
    wrong: ['Is the rent include water and electric?', 'Rent have water electricity inside?'],
    tip: 'utilities = 水電瓦斯等公共費用。utilities included 是租屋廣告常見字。'
  },
  {
    id: 'house-02',
    cat: 'housing',
    zh: '問押金要付多少',
    en: 'How much is the security deposit?',
    wrong: ['How much money I put first?', 'How many is the guarantee money?'],
    tip: 'security deposit = 押金；first and last month\'s rent 是先付第一個月和最後一個月租金。'
  },
  {
    id: 'house-03',
    cat: 'housing',
    zh: '跟房東說水管漏水',
    en: 'Hi, there\'s a leak under the kitchen sink. Could someone take a look?',
    wrong: ['My kitchen water is running out the pipe.', 'Water pipe broken, come fix fast.'],
    tip: 'There\'s a leak... 說漏水；Could someone take a look? 請人來處理比命令句客氣。'
  },
  {
    id: 'house-04',
    cat: 'housing',
    zh: '問可不可以養寵物',
    en: 'Are pets allowed in the building?',
    wrong: ['Can I raise a dog in here?', 'Is it OK keep animal?'],
    tip: 'Are pets allowed? / Is it pet-friendly? 是問能否養寵物的自然說法；「養」不要直譯成 raise。'
  },
  {
    id: 'house-05',
    cat: 'housing',
    zh: '問租約最短要簽多久',
    en: "What's the minimum lease term?",
    wrong: ['The contract at least sign how long?', 'How short can I rent?'],
    tip: 'lease = 租約；lease term = 租期。sign a one-year lease 是簽一年約。'
  },
  {
    id: 'house-06',
    cat: 'housing',
    zh: '鄰居太吵，客氣地請他小聲一點',
    en: "Hi, sorry to bother you, but could you keep the noise down a bit? It's pretty late.",
    wrong: ['You are too noisy! Shut up!', 'Your sound is very big, please small.'],
    tip: 'Sorry to bother you, but... 開頭；keep the noise down = 小聲一點。'
  },
  {
    id: 'house-07',
    cat: 'housing',
    zh: '問垃圾什麼時候收',
    en: 'Which day is trash pickup?',
    wrong: ['When the garbage car comes?', 'Rubbish throw what day?'],
    tip: '美式 trash / garbage pickup，英式 bin collection。recycling = 資源回收。'
  },
  {
    id: 'house-08',
    cat: 'housing',
    zh: '通知房東打算搬走',
    en: "I wanted to let you know I'm planning to move out at the end of next month.",
    wrong: ['I will move away from your house next next month.', 'I go out of here soon, bye.'],
    tip: 'move out = 搬出去；give notice = 提前通知。I wanted to let you know... 語氣柔和。'
  },
  {
    id: 'house-09',
    cat: 'housing',
    zh: '問附近交通方不方便',
    en: 'How convenient is public transportation around here?',
    wrong: ['Here traffic is convenient or not?', 'Is the traffic easy here?'],
    tip: '中文的「交通方便」是 public transportation 或 easy to get around；traffic 是車流量（塞不塞車）。'
  },
  {
    id: 'house-10',
    cat: 'housing',
    zh: '熱水器壞了，沒有熱水',
    en: "There's no hot water. I think the water heater is broken.",
    wrong: ['The hot water is dead.', 'Water no hot, machine broken.'],
    tip: 'water heater = 熱水器。There\'s no hot water. 描述狀況很直接清楚。'
  },

  // ==================== 🏦 銀行郵局 ====================
  {
    id: 'bank-01',
    cat: 'bank',
    zh: '想開一個帳戶',
    en: "I'd like to open a bank account.",
    wrong: ['I want to make a bank number.', 'Please open me an account book.'],
    tip: 'open an account = 開戶；close an account = 結清帳戶。'
  },
  {
    id: 'bank-02',
    cat: 'bank',
    zh: '想把台幣換成美金',
    en: "I'd like to exchange some Taiwan dollars for US dollars.",
    wrong: ['I want change NT to USD money.', 'Give me US money for my money.'],
    tip: 'exchange A for B = 把 A 換成 B；exchange rate = 匯率。'
  },
  {
    id: 'bank-03',
    cat: 'bank',
    zh: '提款機吃掉了我的卡',
    en: 'The ATM swallowed my card.',
    wrong: ['The ATM ate my card and won\'t spit.', 'My card is inside machine, cannot out.'],
    tip: 'The ATM swallowed / kept my card. 是固定說法。'
  },
  {
    id: 'bank-04',
    cat: 'bank',
    zh: '想寄包裹到日本',
    en: "I'd like to send this package to Japan.",
    wrong: ['I want mail this box go Japan.', 'This thing send to Japan, please.'],
    tip: 'send a package / parcel to... 寄包裹；美式 package、英式 parcel。'
  },
  {
    id: 'bank-05',
    cat: 'bank',
    zh: '問寄到那邊要多久',
    en: 'How long will it take to get there?',
    wrong: ['How many days it arrive?', 'When it will reach to there?'],
    tip: 'How long will it take to get there? 寄東西、搭車都適用。'
  },
  {
    id: 'bank-06',
    cat: 'bank',
    zh: '想把錢轉到別的帳戶',
    en: "I'd like to transfer money to another account.",
    wrong: ['I want to turn money to other account.', 'Move my money to there.'],
    tip: 'transfer money = 轉帳；wire transfer = 電匯。'
  },
  {
    id: 'bank-07',
    cat: 'bank',
    zh: '信用卡掉了，要掛失',
    en: 'I need to report a lost credit card.',
    wrong: ['I want to hang lost my card.', 'My card missing, stop it.'],
    tip: 'report a lost / stolen card = 掛失；freeze / cancel the card 是停用。'
  },
  {
    id: 'bank-08',
    cat: 'bank',
    zh: '問有沒有手續費',
    en: 'Is there a fee for that?',
    wrong: ['Do I need pay hand money?', 'Is there a procedure money?'],
    tip: '手續費是 fee 或 service charge；不要直譯成 hand money。'
  },
  {
    id: 'bank-09',
    cat: 'bank',
    zh: '想寄掛號信',
    en: "I'd like to send this by registered mail.",
    wrong: ['I want to send hanging number letter.', 'Please register my letter mail.'],
    tip: 'registered mail = 掛號；express mail = 快捷；tracking number = 追蹤號碼。'
  },
  {
    id: 'bank-10',
    cat: 'bank',
    zh: '行員請你填表，問要填哪裡',
    ask: 'Please fill out this form.',
    en: 'Sure. Which parts do I need to fill in?',
    wrong: ['OK, where I write?', 'Fill where? All?'],
    tip: 'fill out a form = 填表格；fill in 常用在填空格。'
  },

  // ==================== 🏋️ 運動健身 ====================
  {
    id: 'gym-01',
    cat: 'gym',
    zh: '問健身房會員一個月多少',
    en: 'How much is a monthly membership?',
    wrong: ['One month member how much money?', 'How much to be a member one month?'],
    tip: 'monthly membership = 月費會員；day pass = 單日票。'
  },
  {
    id: 'gym-02',
    cat: 'gym',
    zh: '問器材還要用多久',
    en: 'Excuse me, how many sets do you have left?',
    wrong: ['Excuse me, when you finish this machine?', 'You use very long, give me.'],
    tip: '健身房禮貌問法：How many sets do you have left? 或 Mind if I work in with you?（輪流用）'
  },
  {
    id: 'gym-03',
    cat: 'gym',
    zh: '說自己剛開始健身',
    en: "I'm pretty new to working out.",
    wrong: ['I am a new hand of gym.', 'I just start body building.'],
    tip: 'be new to something = 剛接觸；work out = 運動健身。'
  },
  {
    id: 'gym-04',
    cat: 'gym',
    zh: '請教練示範正確姿勢',
    en: 'Could you show me the proper form?',
    wrong: ['Teach me correct posture to do.', 'Can you do one time for me see?'],
    tip: '運動的「動作姿勢」英文常說 form：Keep good form.'
  },
  {
    id: 'gym-05',
    cat: 'gym',
    zh: '說今天腿很痠',
    en: 'My legs are really sore today.',
    wrong: ['My legs are very sour.', 'My leg is acid.'],
    tip: '肌肉痠痛是 sore，sour 是味道酸！'
  },
  {
    id: 'gym-06',
    cat: 'gym',
    zh: '約朋友週末一起去爬山',
    en: 'Do you want to go hiking this weekend?',
    wrong: ['Do you want to climb mountain this weekend?', 'Weekend we go to mountain walk?'],
    tip: '一般爬山健行是 go hiking；climb a mountain 聽起來像攀登高山。'
  },
  {
    id: 'gym-07',
    cat: 'gym',
    zh: '問更衣室在哪裡',
    en: 'Where is the locker room?',
    wrong: ['Where is change clothes place?', 'Where I can change my body?'],
    tip: 'locker room = 更衣室；locker = 置物櫃。'
  },
  {
    id: 'gym-08',
    cat: 'gym',
    zh: '朋友問你多常運動',
    ask: 'How often do you work out?',
    en: 'About three times a week.',
    wrong: ['Three times one week time.', 'I sport three.'],
    tip: '頻率：once a week / twice a week / three times a week。'
  },
  {
    id: 'gym-09',
    cat: 'gym',
    zh: '說自己在減重',
    en: "I'm trying to lose some weight.",
    wrong: ['I am reducing my fat body.', 'I want to lose fat meat.'],
    tip: 'lose weight = 減重；gain weight = 變胖；get in shape = 練好身材。'
  },
  {
    id: 'gym-10',
    cat: 'gym',
    zh: '運動完說好累但很爽快',
    en: "I'm exhausted, but it feels great!",
    wrong: ['I am very tired but very cool.', 'Tired die, but happy.'],
    tip: 'exhausted = 累壞了；it feels great 表達運動後的舒暢。'
  },

  // ==================== 💬 閒聊接話（進階） ====================
  {
    id: 'small-01',
    cat: 'smalltalk',
    zh: '對方說他剛從日本旅行回來，順著聊下去',
    ask: 'I just got back from a trip to Japan.',
    en: 'Oh, nice! How was it? Where did you go?',
    wrong: ['OK. I also went before.', 'Japan is a country in Asia.'],
    tip: '閒聊的關鍵是「反應＋追問」：Oh, nice! 之後用開放式問題 How was it? 讓對方多說。'
  },
  {
    id: 'small-02',
    cat: 'smalltalk',
    zh: '等電梯時跟同事聊天氣',
    en: "Crazy weather we're having, huh?",
    wrong: ['Today weather is very weather.', 'What is the weather of today?'],
    tip: '...we\'re having, huh? 是英文閒聊經典開場，對方通常會接 I know, right?'
  },
  {
    id: 'small-03',
    cat: 'smalltalk',
    zh: '表示完全同意對方',
    ask: 'Mondays are the worst.',
    en: 'Tell me about it!',
    wrong: ['Please tell me about Monday.', 'Yes, it is the worst day of the week in the calendar.'],
    tip: 'Tell me about it! 不是真的要對方講，而是「就是說啊！」。也可以說 I know, right?'
  },
  {
    id: 'small-04',
    cat: 'smalltalk',
    zh: '想換個話題',
    en: 'By the way, have you seen any good movies lately?',
    wrong: ['Change topic. Movies?', 'Stop talking this. Next topic.'],
    tip: 'By the way... / Speaking of which... 是自然轉換話題的方式。'
  },
  {
    id: 'small-05',
    cat: 'smalltalk',
    zh: '對方分享好消息（升職），熱情回應',
    ask: 'I finally got the promotion!',
    en: "No way! That's amazing — you totally deserve it!",
    wrong: ['Really? I don\'t believe.', 'Promotion is good for money.'],
    tip: 'No way! 在這裡是驚喜的「不會吧！」；You deserve it. = 這是你應得的。'
  },
  {
    id: 'small-06',
    cat: 'smalltalk',
    zh: '聊天時想表示自己有在聽、請對方繼續說',
    en: 'Really? Then what happened?',
    wrong: ['And? And? And?', 'I am listening your story.'],
    tip: 'Then what happened? / And then? 讓對方知道你很投入。'
  },
  {
    id: 'small-07',
    cat: 'smalltalk',
    zh: '想禮貌地結束閒聊',
    en: "Well, I'll let you get back to work. Talk to you later!",
    wrong: ['OK, I am bored now. Bye.', 'Our talking is finished.'],
    tip: "I'll let you get back to... 是把「結束對話」包裝成體貼對方，非常好用。"
  },
  {
    id: 'small-08',
    cat: 'smalltalk',
    zh: '忘記對方名字，委婉再問一次',
    en: "I'm so sorry, I've forgotten your name. Could you remind me?",
    wrong: ['What is your name again? I forgot you.', 'Who are you again?'],
    tip: '先道歉再請對方 remind me，比直接問 Who are you? 有禮得多。'
  },
  {
    id: 'small-09',
    cat: 'smalltalk',
    zh: '對方抱怨工作很忙，表示理解',
    ask: "Work has been crazy this month.",
    en: 'I hear you. Hopefully things calm down soon.',
    wrong: ['You should work less crazy.', 'I am not busy, so I don\'t know.'],
    tip: 'I hear you. = 我懂你的感受；Hopefully... 給個溫暖的祝福。'
  },
  {
    id: 'small-10',
    cat: 'smalltalk',
    zh: '聽到有趣的事，說「真的假的？」',
    ask: 'My cat learned how to open the fridge.',
    en: 'Are you serious? That\'s hilarious!',
    wrong: ['Is it real or fake?', 'True or false question?'],
    tip: '「真的假的」說 Are you serious? / Seriously? / No way!；hilarious = 超好笑。'
  },

  // ==================== 🙅 委婉拒絕（進階） ====================
  {
    id: 'decline-01',
    cat: 'decline',
    zh: '同事請你週末加班，委婉拒絕',
    ask: 'Could you come in on Saturday to help with the project?',
    en: "I wish I could, but I've already made plans this weekend.",
    wrong: ["No. Saturday is my day.", "I don't want to work on weekend."],
    tip: 'I wish I could, but... 表示「我也想但做不到」，拒絕得不傷人。'
  },
  {
    id: 'decline-02',
    cat: 'decline',
    zh: '推銷員一直推銷，禮貌但堅定地拒絕',
    ask: 'This plan is only available today!',
    en: "Thanks, but I'm not interested.",
    wrong: ['I have no interesting.', 'Go away, I hate this.'],
    tip: "I'm not interested. 簡短堅定又不失禮；注意是 interested，不是 interesting。"
  },
  {
    id: 'decline-03',
    cat: 'decline',
    zh: '朋友借錢，委婉拒絕',
    ask: 'Could you lend me some money until next week?',
    en: "I'm really sorry, but I'm not in a position to lend money right now.",
    wrong: ['No money for you.', 'I am poor, I have no money to borrow you.'],
    tip: "I'm not in a position to... = 我目前沒辦法…，是很成熟的拒絕說法。注意 lend（借出）和 borrow（借入）。"
  },
  {
    id: 'decline-04',
    cat: 'decline',
    zh: '主人一直夾菜，表示吃飽了',
    ask: 'Have some more!',
    en: "Thank you, but I'm stuffed. It was delicious!",
    wrong: ['No, I am full of food.', 'Stop, my stomach is exploding.'],
    tip: "I'm stuffed. = 吃得好飽；拒絕後稱讚食物，主人會很開心。"
  },
  {
    id: 'decline-05',
    cat: 'decline',
    zh: '被邀請參加不想去的活動，保留餘地',
    ask: 'Do you want to join our book club?',
    en: "That sounds interesting, but I don't think I can commit right now. Maybe down the road?",
    wrong: ['Book club is boring for me.', 'No time, never.'],
    tip: "commit = 承諾投入；down the road = 以後。先肯定再婉拒，還留了後路。"
  },
  {
    id: 'decline-06',
    cat: 'decline',
    zh: '主管要你接新任務，但手上太滿',
    ask: 'Can you take on the new client account?',
    en: "I'd like to help, but I'm stretched pretty thin right now. Could we revisit this next month?",
    wrong: ['I am too busy, find other people.', 'No, my work is already many.'],
    tip: "be stretched thin = 分身乏術；Could we revisit this...? 提出替代方案。"
  },
  {
    id: 'decline-07',
    cat: 'decline',
    zh: '不想回答私人問題（薪水）',
    ask: 'So how much do you make?',
    en: "Ha, I'd rather not get into that, if you don't mind.",
    wrong: ['It is a secret, I will not say.', 'Why you ask my money?'],
    tip: "I'd rather not get into that. = 我不太想聊這個；加 if you don't mind 更柔和。"
  },
  {
    id: 'decline-08',
    cat: 'decline',
    zh: '店員推薦加購，說不用了',
    ask: 'Would you like to add a dessert for just two dollars more?',
    en: "I'm good, thanks.",
    wrong: ['No dessert, I am fat.', "No thank you, I don't need it any more forever."],
    tip: "I'm good, thanks. / I'll pass, thanks. 是最輕鬆的「不用了」。"
  },
  {
    id: 'decline-09',
    cat: 'decline',
    zh: '朋友約喝酒，說今天想早點休息',
    ask: 'Drinks after work?',
    en: "I'm going to call it an early night, but have fun!",
    wrong: ['I want to sleep early, so no.', 'I go home sleep, you drink.'],
    tip: 'call it an early night = 今天早點休息；加 have fun! 讓對方不尷尬。'
  },
  {
    id: 'decline-10',
    cat: 'decline',
    zh: '需要時間考慮，不想當場答應',
    ask: 'So, do we have a deal?',
    en: 'Let me sleep on it and get back to you tomorrow.',
    wrong: ['Let me go to bed and think.', 'I will dream about it.'],
    tip: 'sleep on it = 考慮一晚再決定，談判、買東西都好用。'
  },

  // ==================== 😤 抱怨客訴（進階） ====================
  {
    id: 'complain-01',
    cat: 'complain',
    zh: '餐點等太久，客氣地問服務生',
    en: "Excuse me, we ordered about 40 minutes ago. Could you check on our food?",
    wrong: ['Why so slow? We are hungry!', 'Our food is lost?'],
    tip: '說出具體時間 + Could you check on...? 是有效又有禮的催促。'
  },
  {
    id: 'complain-02',
    cat: 'complain',
    zh: '網購收到的東西壞了',
    en: 'The item I received was damaged. I\'d like a replacement, please.',
    wrong: ['Your thing is broken, you are bad shop.', 'I got a broken one, what you do?'],
    tip: 'damaged = 損壞；replacement = 換新品；refund = 退款。直接說出你要的解決方式。'
  },
  {
    id: 'complain-03',
    cat: 'complain',
    zh: '飯店房間沒打掃，跟櫃台反映',
    en: "Hi, our room hasn't been cleaned yet. Could you send someone up?",
    wrong: ['Our room is very dirty like a pig.', 'Nobody clean, I am angry.'],
    tip: 'hasn\'t been cleaned 用現在完成被動式描述狀況；send someone up = 派人上來。'
  },
  {
    id: 'complain-04',
    cat: 'complain',
    zh: '帳單金額不對，請對方再確認',
    en: "I think there might be a mistake on the bill. Could you double-check it?",
    wrong: ['Your bill is wrong, you cheat.', 'This money number is not correct for sure.'],
    tip: 'there might be a mistake 語氣保留；double-check = 再確認一次。'
  },
  {
    id: 'complain-05',
    cat: 'complain',
    zh: '客服一直推託，要求找主管',
    en: "I understand, but I'd like to speak with a manager, please.",
    wrong: ['You are useless. Give me your boss.', 'Call the big boss now!'],
    tip: "先 I understand 表示理解，再提出 I'd like to speak with a manager，冷靜但堅定。"
  },
  {
    id: 'complain-06',
    cat: 'complain',
    zh: '表達不滿但保持禮貌',
    en: "To be honest, I'm a bit disappointed with the service today.",
    wrong: ['Your service is so bad, I hate it.', 'I am very unhappy face now.'],
    tip: "To be honest... / I'm a bit disappointed... 表達不滿又不失風度。"
  },
  {
    id: 'complain-07',
    cat: 'complain',
    zh: '說明問題已經發生好幾次了',
    en: "This is the third time this has happened, so I'd really appreciate a permanent fix.",
    wrong: ['Again and again and again broken!', 'Three times! You never learn!'],
    tip: "This is the third time... 用事實強調嚴重性；I'd appreciate... 提出期待。"
  },
  {
    id: 'complain-08',
    cat: 'complain',
    zh: '客服道歉後，問要怎麼補償',
    ask: "We're very sorry for the inconvenience.",
    en: 'I appreciate that. What can you do to make this right?',
    wrong: ['Sorry is not enough, give me money.', 'OK. And then?'],
    tip: 'make this right = 彌補、處理好；先接受道歉再談解決方案。'
  },
  {
    id: 'complain-09',
    cat: 'complain',
    zh: '飲料裡有異物',
    en: "Excuse me, I think there's something in my drink.",
    wrong: ['There is a bug swimming, you want to kill me?', 'My drink has a strange guest.'],
    tip: "I think there's something in my... 冷靜描述，店家通常會馬上更換。"
  },
  {
    id: 'complain-10',
    cat: 'complain',
    zh: '問題解決後，謝謝對方處理',
    en: 'Thanks for sorting this out so quickly. I really appreciate it.',
    wrong: ['Finally you fix it.', 'OK, now you are good.'],
    tip: 'sort out = 處理好、搞定；客訴結束時道謝，關係會更好。'
  },

  // ==================== ✉️ 商務書信（進階） ====================
  {
    id: 'email-01',
    cat: 'email',
    zh: 'Email 開頭，表示希望對方一切都好',
    en: 'I hope this email finds you well.',
    wrong: ['I hope you are fine and good.', 'Hello, how are you, I am fine.'],
    tip: 'I hope this email finds you well. 是正式信件的經典開頭；熟一點可以寫 Hope you\'re doing well.'
  },
  {
    id: 'email-02',
    cat: 'email',
    zh: '寫信跟進之前的事',
    en: "I'm following up on my email from last week regarding the proposal.",
    wrong: ['I write again because you no reply.', 'Why you not answer my last email?'],
    tip: 'follow up on... = 跟進；regarding = 關於。避免責怪語氣。'
  },
  {
    id: 'email-03',
    cat: 'email',
    zh: '回信晚了，表示抱歉',
    en: 'Apologies for the delayed response.',
    wrong: ['Sorry I am late to answer your letter.', 'Sorry, I was lazy to reply.'],
    tip: 'Apologies for the delayed response. / Sorry for the late reply. 都很常用。'
  },
  {
    id: 'email-04',
    cat: 'email',
    zh: '請對方有問題隨時聯絡',
    en: "Please don't hesitate to reach out if you have any questions.",
    wrong: ['If you have question, you can ask me anytime OK.', 'Any problem, call me.'],
    tip: "Please don't hesitate to reach out... = 有任何問題請隨時聯絡，信尾超常用。"
  },
  {
    id: 'email-05',
    cat: 'email',
    zh: '請對方方便時盡快回覆',
    en: 'I would appreciate it if you could get back to me at your earliest convenience.',
    wrong: ['Please reply me ASAP quickly.', 'You must answer me today.'],
    tip: 'at your earliest convenience = 在您方便時儘早，比 ASAP 更有禮貌。'
  },
  {
    id: 'email-06',
    cat: 'email',
    zh: '把同事加進信件副本並介紹',
    en: "I've cc'd my colleague, Amy, who will be handling this going forward.",
    wrong: ['I put Amy in the copy, she will do it.', 'Amy is coming to this email to help.'],
    tip: "cc = 副本；going forward = 從現在開始。介紹接手的人很專業。"
  },
  {
    id: 'email-07',
    cat: 'email',
    zh: '確認會議時間',
    en: "Just to confirm, we're meeting on Thursday at 2 p.m., correct?",
    wrong: ['Thursday 2 p.m. meeting, right or wrong?', 'I confirm you Thursday 2.'],
    tip: 'Just to confirm... 是確認細節的禮貌開頭，結尾加 correct? 或 right?'
  },
  {
    id: 'email-08',
    cat: 'email',
    zh: '提醒對方截止日快到了',
    en: 'Just a friendly reminder that the deadline is this Friday.',
    wrong: ['Don\'t forget! Friday is deadline!', 'I remind you the deadline is coming to kill.'],
    tip: 'Just a friendly reminder... 讓提醒聽起來不像催促。'
  },
  {
    id: 'email-09',
    cat: 'email',
    zh: '信件結尾，期待對方回覆',
    en: 'I look forward to hearing from you.',
    wrong: ['I look forward to hear from you.', 'Waiting your answer.'],
    tip: 'look forward to 後面接名詞或動名詞：hearing，不是 hear。'
  },
  {
    id: 'email-10',
    cat: 'email',
    zh: '附上檔案請對方審閱',
    en: 'Please find attached the revised draft for your review.',
    wrong: ['Attached file please check and receive.', 'I give you the new file, look.'],
    tip: 'Please find attached... for your review. 是正式附件說法；revised draft = 修訂稿。'
  }
];
