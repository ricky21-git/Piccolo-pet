import type { EnglishPhrase } from './englishPhrases';

/** 🗣️ 英文會話題庫・擴充包 2-2（聚會社交、孩子學校、科技網路、商務會議、客服電話） */
export const ENGLISH_PHRASES_MORE_2: readonly EnglishPhrase[] = [
  // ==================== 🎉 聚會社交 ====================
  {
    id: 'party-01',
    cat: 'party',
    zh: '到朋友家聚會，送上帶來的酒',
    ask: 'Hey, you made it! Come on in.',
    en: 'Thanks for having me! I brought some wine.',
    wrong: ['Thank you invite me. This wine for you eat.', 'I come. Give you wine.'],
    tip: 'Thanks for having me! 是被邀請到別人家時最自然的道謝；酒是 drink 不是 eat。'
  },
  {
    id: 'party-02',
    cat: 'party',
    zh: '問主人需不需要幫忙',
    en: 'Is there anything I can help with?',
    wrong: ['You need my help or not?', 'What can I help you do something?'],
    tip: 'Is there anything I can help with? / Can I give you a hand? 都是到別人家很貼心的一句。'
  },
  {
    id: 'party-03',
    cat: 'party',
    zh: '介紹自己的朋友給別人認識',
    en: "Sarah, this is my friend Kevin. We work together.",
    wrong: ['Sarah, he is Kevin, my same company friend.', 'Let me introduce, this one is Kevin.'],
    tip: '介紹人用 This is...，不用 He is...；接著補一句關係（We work together.）方便雙方聊起來。'
  },
  {
    id: 'party-04',
    cat: 'party',
    zh: '問對方怎麼認識主人的',
    ask: 'Hi, I\'m Mark.',
    en: "Nice to meet you, Mark. How do you know Lisa?",
    wrong: ['Nice to meet you. How you and Lisa know?', 'Mark, Lisa is your what?'],
    tip: 'How do you know + 主人名字? 是聚會上跟陌生人開話題的萬用句。'
  },
  {
    id: 'party-05',
    cat: 'party',
    zh: 'BBQ 時說肉烤得很好吃',
    en: 'These burgers are amazing. You have to give me your secret!',
    wrong: ['This meat is very delicious, how you make?', 'Your burger is not bad lah.'],
    tip: 'amazing 比 delicious 更口語；You have to give me your secret! 是稱讚廚藝的俏皮說法。'
  },
  {
    id: 'party-06',
    cat: 'party',
    zh: '舉杯敬壽星',
    en: "Let's raise a glass to Amy. Happy birthday!",
    wrong: ['Everybody dry the cup for Amy!', 'We drink Amy birthday together!'],
    tip: "raise a glass to someone = 舉杯敬某人；「乾杯」不要直譯成 dry the cup，說 Cheers! 就好。"
  },
  {
    id: 'party-07',
    cat: 'party',
    zh: '婉拒再喝一杯',
    ask: 'Can I get you another drink?',
    en: "I'm good for now, thanks. I'm driving tonight.",
    wrong: ['No, I don\'t want your drink.', 'I cannot drink more, I will be drunk die.'],
    tip: "I'm good, thanks. 是客氣婉拒的說法；加上理由（I'm driving.）聽起來更自然不失禮。"
  },
  {
    id: 'party-08',
    cat: 'party',
    zh: '聚會上不知道怎麼回家，問人可不可以載一程',
    en: 'Are you heading downtown? Could I get a ride?',
    wrong: ['Can you carry me go home?', 'You drive me downtown, OK?'],
    tip: 'get a ride / give someone a ride = 搭便車、載人一程；carry 是用手抱或扛。'
  },
  {
    id: 'party-09',
    cat: 'party',
    zh: '準備先離開，禮貌地跟主人告別',
    en: "I should get going. Thanks again, I had a great time!",
    wrong: ['I go now. Bye bye.', 'Your party is finish for me. I leave first.'],
    tip: "I should get going. / I'd better head out. 是準備離開的委婉開場；再加一句 I had a great time 道謝。"
  },
  {
    id: 'party-10',
    cat: 'party',
    zh: '回應主人「下次再來」的邀約',
    ask: 'We should do this again soon!',
    en: "Definitely! Next time it's at my place.",
    wrong: ['Yes, next time go my house.', 'OK, you invite me again.'],
    tip: "Next time it's at my place. = 下次換我家辦，是禮尚往來的自然回應；place 常指「住處」。"
  },

  // ==================== 🏫 孩子學校 ====================
  {
    id: 'school-01',
    cat: 'school',
    zh: '打電話幫孩子請病假',
    en: "Hi, this is Leo's mom. He's sick and won't be in today.",
    wrong: ['Hello, Leo is sick, he ask leave today.', 'Leo cannot go to school because he has a sick.'],
    tip: "won't be in today = 今天不會到校／到班；「請假」不要直譯成 ask leave。"
  },
  {
    id: 'school-02',
    cat: 'school',
    zh: '問老師孩子在學校的表現',
    en: "How is Emma doing in class?",
    wrong: ['How is Emma doing performance in class?', 'Emma in class is how?'],
    tip: 'How is she doing? 是問近況、表現最自然的說法；performance 太像在評考績。'
  },
  {
    id: 'school-03',
    cat: 'school',
    zh: '告訴老師孩子有食物過敏',
    en: 'Just so you know, my son is allergic to peanuts.',
    wrong: ['My son has peanut allergic.', 'My son cannot eat peanut, he will be dangerous.'],
    tip: 'be allergic to... = 對…過敏；Just so you know 用來提醒對方一件重要的事。'
  },
  {
    id: 'school-04',
    cat: 'school',
    zh: '跟老師說今天會由別人來接小孩',
    en: "My sister will be picking up Mia today.",
    wrong: ['Today my sister will catch Mia.', 'My sister go to take Mia back home today.'],
    tip: 'pick up = 接（人）；drop off = 送（人）。catch 是「抓」，不是接小孩。'
  },
  {
    id: 'school-05',
    cat: 'school',
    zh: '回答老師家長會的時間',
    ask: 'Would Tuesday at 4 work for the parent-teacher conference?',
    en: 'Tuesday at 4 works for me. See you then.',
    wrong: ['Tuesday 4 o\'clock is OK for me no problem.', 'I can Tuesday. You wait me.'],
    tip: 'parent-teacher conference = 家長會（親師面談）；... works for me 是答應時間的標準句。'
  },
  {
    id: 'school-06',
    cat: 'school',
    zh: '擔心孩子在學校被欺負，想跟老師談',
    en: "I'm a little worried. I think Ben is being bullied.",
    wrong: ['Ben is bullying by other kids.', 'Somebody always hit Ben, you must punish them.'],
    tip: 'be bullied = 被霸凌（被動式）；先說 I\'m a little worried 讓對話語氣平和。'
  },
  {
    id: 'school-07',
    cat: 'school',
    zh: '問校外教學需要帶什麼',
    en: 'What does she need to bring for the field trip?',
    wrong: ['Outside teaching need bring what?', 'What she should take for the school outside trip?'],
    tip: 'field trip = 校外教學；「帶東西去」用 bring。'
  },
  {
    id: 'school-08',
    cat: 'school',
    zh: '說孩子功課跟不上，想請老師幫忙',
    en: "He's been struggling with math. Is there anything we can do?",
    wrong: ['His math is very bad, you teach him more.', 'He is not follow up with math.'],
    tip: 'struggle with... = 在某方面有困難；Is there anything we can do? 表示家長願意一起配合。'
  },
  {
    id: 'school-09',
    cat: 'school',
    zh: '主動表示願意當學校活動志工',
    ask: 'We need a few parent volunteers for the school fair.',
    en: "I'd be happy to help. Count me in!",
    wrong: ['OK, I can go to be the volunteer worker.', 'I join, I join.'],
    tip: 'Count me in! = 算我一份；volunteer 本身就是志工，不用再加 worker。'
  },
  {
    id: 'school-10',
    cat: 'school',
    zh: '問家長群組怎麼加入',
    en: "Is there a group chat for the parents in this class?",
    wrong: ['Have a parents group in this class?', 'This class parents have Line or no?'],
    tip: 'group chat = 群組聊天；國外常用 WhatsApp group，問法通用。'
  },

  // ==================== 💻 科技網路 ====================
  {
    id: 'tech-01',
    cat: 'tech',
    zh: '說家裡網路一直斷線',
    en: 'My Wi-Fi keeps dropping out.',
    wrong: ['My internet always break line.', 'The Wi-Fi is cut cut cut.'],
    tip: 'keep + V-ing = 一直發生；drop out / keep disconnecting 都是「斷線」的說法。'
  },
  {
    id: 'tech-02',
    cat: 'tech',
    zh: '建議對方重新開機試試',
    ask: "My laptop is frozen. I can't click anything.",
    en: 'Have you tried restarting it?',
    wrong: ['You open again the computer.', 'Do you close and open it already?'],
    tip: 'restart / reboot = 重新開機；frozen = 當機、畫面卡住。'
  },
  {
    id: 'tech-03',
    cat: 'tech',
    zh: '忘記密碼，要重設',
    en: 'I forgot my password, so I need to reset it.',
    wrong: ['I forget my password, need to set again.', 'My password is lost, give me a new.'],
    tip: 'reset your password = 重設密碼；網站上的連結常寫 Forgot password?'
  },
  {
    id: 'tech-04',
    cat: 'tech',
    zh: '視訊時聽不到對方聲音',
    en: "Sorry, you're breaking up. Can you hear me?",
    wrong: ['Your voice is broken, I no hear.', 'Your sound is not here.'],
    tip: "You're breaking up. = 你的聲音斷斷續續；視訊或電話訊號不好時常用。"
  },
  {
    id: 'tech-05',
    cat: 'tech',
    zh: '提醒對方視訊時忘記開麥克風',
    ask: 'Can everyone hear me?',
    en: "I think you're on mute.",
    wrong: ['You are no sound now.', 'Your mic is closing.'],
    tip: "You're on mute. = 你目前是靜音；unmute 是取消靜音。"
  },
  {
    id: 'tech-06',
    cat: 'tech',
    zh: '說手機快沒電了',
    en: "My phone's about to die. Do you have a charger?",
    wrong: ['My phone has no electricity soon.', 'My phone is going to dead, borrow me charger.'],
    tip: 'die 可指手機沒電；borrow 是「借入」，向人借要說 Can I borrow... 或 Do you have...?'
  },
  {
    id: 'tech-07',
    cat: 'tech',
    zh: '問 App 要怎麼下載',
    en: 'Where can I download the app?',
    wrong: ['Where to down the app?', 'How I can get this app in my phone inside?'],
    tip: 'download the app 或 Is it on the App Store? 都很常用；「下載」不能只說 down。'
  },
  {
    id: 'tech-08',
    cat: 'tech',
    zh: '網購的包裹顯示已送達但沒收到',
    en: "It says my package was delivered, but I never got it.",
    wrong: ['The system say arrived, but I don\'t see the thing.', 'My package is delivered but disappear.'],
    tip: 'It says... = 上面顯示…；I never got it 說明完全沒收到。'
  },
  {
    id: 'tech-09',
    cat: 'tech',
    zh: '請對方把連結傳給你',
    ask: 'I found a great article about it.',
    en: 'Oh nice, can you send me the link?',
    wrong: ['Throw me the link.', 'Give me the website address go my phone.'],
    tip: 'send me the link = 傳連結給我；也可說 Can you text / email it to me?'
  },
  {
    id: 'tech-10',
    cat: 'tech',
    zh: '說手機需要更新軟體',
    en: 'I need to update my phone. It keeps crashing.',
    wrong: ['My phone need to new the system.', 'I must upgrade, the phone always die off.'],
    tip: 'update = 更新軟體；crash = 程式閃退、當掉。'
  },

  // ==================== 📊 商務會議 ====================
  {
    id: 'meeting-01',
    cat: 'meeting',
    zh: '開場：謝謝大家來，直接進入正題',
    en: "Thanks for joining, everyone. Let's get started.",
    wrong: ['OK everybody, now meeting start, listen to me.', 'Thank you to come. We begin to meeting.'],
    tip: "Thanks for joining 適用實體與線上會議；Let's get started 是最標準的開場句。"
  },
  {
    id: 'meeting-02',
    cat: 'meeting',
    zh: '說明今天會議的主要目的',
    en: 'The main goal today is to finalize the budget.',
    wrong: ['Today we meeting is for the budget decide.', 'Today\'s purpose is let budget become final.'],
    tip: 'finalize = 定案、敲定；The main goal today is... 讓與會者一開始就知道重點。'
  },
  {
    id: 'meeting-03',
    cat: 'meeting',
    zh: '禮貌地表示同意對方的觀點',
    ask: 'I think we should launch in March instead of May.',
    en: "I agree with you. That gives us more time to test.",
    wrong: ['I am agree with you.', 'Yes yes, whatever you say.'],
    tip: 'agree 是動詞，不加 am；同意後補充理由，會議上更有說服力。'
  },
  {
    id: 'meeting-04',
    cat: 'meeting',
    zh: '委婉地表達不同意見',
    ask: 'I think we should cut the marketing budget.',
    en: "I see your point, but I'm not sure that's the best approach.",
    wrong: ['No, that is a bad idea.', 'You are wrong, we cannot cut it.'],
    tip: "I see your point, but... 先肯定再表達保留，是英文會議裡最常見的委婉反對方式。"
  },
  {
    id: 'meeting-05',
    cat: 'meeting',
    zh: '會議中請對方舉個例子說明',
    en: 'Could you give us an example of what that would look like?',
    wrong: ['Give example. I not understand.', 'Your idea is too abstract, explain again.'],
    tip: 'Could you give us an example...? 請對方具體說明，比直接說聽不懂更專業；look like 表示「實際會是什麼樣子」。'
  },
  {
    id: 'meeting-06',
    cat: 'meeting',
    zh: '想插話補充一點',
    en: 'Sorry to interrupt, but could I add something here?',
    wrong: ['Wait, stop, I want to talk.', 'Let me say, you listen first.'],
    tip: 'Sorry to interrupt, but... 是會議中禮貌插話的標準開頭。'
  },
  {
    id: 'meeting-07',
    cat: 'meeting',
    zh: '話題偏了，把討論拉回主題',
    en: "Let's get back to the main topic, shall we?",
    wrong: ['You are talking nonsense, change back.', 'Stop talk other things.'],
    tip: "get back to... = 回到…話題；結尾加 shall we? 語氣更柔和。"
  },
  {
    id: 'meeting-08',
    cat: 'meeting',
    zh: '總結今天討論的重點',
    en: "To sum up, we've agreed to move the deadline to Friday.",
    wrong: ['Final, we decide deadline go to Friday.', 'Make a conclusion, deadline Friday, OK?'],
    tip: 'To sum up / To recap 用於總結；move the deadline to... = 把截止日改到…。'
  },
  {
    id: 'meeting-09',
    cat: 'meeting',
    zh: '確認接下來由誰負責',
    en: 'So who will take the lead on this?',
    wrong: ['This thing who will do?', 'Who is the leader of this, raise hand.'],
    tip: 'take the lead on... = 主導、負責某件事；會議尾聲確認分工很重要。'
  },
  {
    id: 'meeting-10',
    cat: 'meeting',
    zh: '提議安排後續會議',
    ask: 'We still have a few open questions.',
    en: "Why don't we schedule a follow-up meeting next week?",
    wrong: ['Next week we meeting again, must come.', 'We need another meet to continue next week time.'],
    tip: "follow-up meeting = 後續會議；Why don't we...? 是委婉提議的好用句型。"
  },

  // ==================== ☎️ 客服電話 ====================
  {
    id: 'service-01',
    cat: 'service',
    zh: '打給客服，說明來電原因',
    ask: 'Thank you for calling. How can I help you today?',
    en: "Hi, I'm calling about a problem with my recent order.",
    wrong: ['Hello, my order has problem, you check.', 'I call because your order is bad.'],
    tip: "I'm calling about... 是打電話開門見山說明來意的標準句。"
  },
  {
    id: 'service-02',
    cat: 'service',
    zh: '客服要你的帳號資訊，提供訂單編號',
    ask: 'Can I have your order number, please?',
    en: "Sure, it's 4-5-7-2-1-9.",
    wrong: ['My number is four hundred fifty-seven thousand...', 'Order number? You find it yourself.'],
    tip: '在電話上報號碼通常一個一個數字念，對方比較好記錄。'
  },
  {
    id: 'service-03',
    cat: 'service',
    zh: '說帳單金額有錯',
    en: "I think there's an error on my bill this month.",
    wrong: ['Your bill is wrong, you cheat my money.', 'My bill money is not correct number.'],
    tip: "I think there's an error... 先用 I think 緩和語氣，不要一開始就指控對方。"
  },
  {
    id: 'service-04',
    cat: 'service',
    zh: '要求退款',
    en: "I'd like to request a refund for this item, please.",
    wrong: ['Give me back my money now.', 'I want return money for this thing.'],
    tip: "request a refund = 申請退款；I'd like to... 比 I want... 客氣得多。"
  },
  {
    id: 'service-05',
    cat: 'service',
    zh: '取消訂閱服務',
    en: "I'd like to cancel my subscription, effective immediately.",
    wrong: ['I don\'t want to order your service anymore, stop it.', 'Please cancel my subscribe.'],
    tip: 'subscription 是名詞（訂閱），subscribe 是動詞；effective immediately = 立即生效。'
  },
  {
    id: 'service-06',
    cat: 'service',
    zh: '客服要你稍候，你表示可以等',
    ask: 'Would you mind holding for a moment?',
    en: "No problem, I'll hold.",
    wrong: ['Yes, I mind. Be quick.', 'OK, I will hold you.'],
    tip: "hold = 電話保留等候；回答 Would you mind...? 說 No problem / Not at all 才是「可以」。"
  },
  {
    id: 'service-07',
    cat: 'service',
    zh: '問題一直沒解決，禮貌地要求轉給主管',
    en: "I appreciate your help, but could I speak with a supervisor?",
    wrong: ['You are useless. Give me your boss.', 'I want to talk to the big boss now.'],
    tip: 'I appreciate your help, but... 先感謝再要求升級處理（escalate），比較不會讓客服反感。'
  },
  {
    id: 'service-08',
    cat: 'service',
    zh: '請客服給你案件編號以便追蹤',
    en: 'Could I get a reference number for this call?',
    wrong: ['Give me the number of this case for prove.', 'What is the call ID number thing?'],
    tip: 'reference number / case number = 案件編號；之後再打來時報這個號碼最省時。'
  },
  {
    id: 'service-09',
    cat: 'service',
    zh: '說已經打來好幾次了，希望這次能解決',
    en: "This is my third call about this. I'd really like it resolved today.",
    wrong: ['I call you three times already, you people never fix.', 'Third time call, still not finish, why?'],
    tip: 'resolved = 問題被解決；陳述事實＋明確期望，表達不滿但不失禮。'
  },
  {
    id: 'service-10',
    cat: 'service',
    zh: '確認客服說的處理方式',
    ask: "We'll issue a credit to your account within 5 business days.",
    en: 'Great. So I should see the credit by next week, right?',
    wrong: ['OK, but if not, I will call to complain you.', 'So money come back to me next week or what?'],
    tip: 'issue a credit = 退款到帳戶（折抵）；business days = 工作天。結尾覆述確認最保險。'
  }
];
