export type CareDomain = 'face' | 'hair' | 'body';

export interface CareStep {
  title: string;
  duration: string;
  desc: string;
  diagramType: 'cleanse' | 'pat' | 'massage' | 'mask' | 'comb' | 'blowdry' | 'scrub' | 'lotion';
  tip: string;
}

export interface CareTutorial {
  id: string;
  domain: CareDomain;
  subCategory: string;
  title: string;
  skinOrType: string;
  timeCost: string;
  coverImg: string;
  summary: string;
  avoidTip: string;
  bonusTip: string;
  steps: CareStep[];
}

export const CARE_DOMAIN_META: Record<
  CareDomain,
  { label: string; emoji: string; cover: string; accent: string; pillBg: string }
> = {
  face: {
    label: '面部护理',
    emoji: '🫧',
    cover: './images/care-face.jpg',
    accent: 'text-[#F45D7D]',
    pillBg: 'bg-[#FFEAF0]',
  },
  hair: {
    label: '头发护理',
    emoji: '💇‍♀️',
    cover: './images/care-hair.jpg',
    accent: 'text-[#8B6CE8]',
    pillBg: 'bg-[#F1ECFF]',
  },
  body: {
    label: '身体护理',
    emoji: '🛁',
    cover: './images/care-body.jpg',
    accent: 'text-[#D98218]',
    pillBg: 'bg-[#FFF5D9]',
  },
};

export const CARE_TUTORIALS: CareTutorial[] = [
  // 面部护理
  {
    id: 'face-hydrate',
    domain: 'face',
    subCategory: '补水维稳',
    title: '三明治水油修护法（换季不卡粉）',
    skinOrType: '干敏肌 / 混干皮',
    timeCost: '约 8 分钟',
    coverImg: './images/care-face.jpg',
    summary: '先用清爽柔肤水软化角质，再用精华油按压锁水，最后薄涂面霜，告别起皮卡粉。',
    avoidTip: '不要用化妆棉大力来回摩擦两颊，容易损伤角质屏障。',
    bonusTip: '上妆前若时间赶，可用湿敷棉贴脸颊 3 分钟代替面膜。',
    steps: [
      {
        title: '温水氨基酸轻洁面',
        duration: '1 分钟',
        desc: '35°C 温水打湿面部，在掌心充分揉出绵密泡沫后再上脸，T 区打圈 15 秒、U 区轻带过。',
        diagramType: 'cleanse',
        tip: '泡沫越细越温和，不用洗到“搓盘子”感。',
      },
      {
        title: '三遍轻拍补水打底',
        duration: '2 分钟',
        desc: '倒硬币大小保湿水在掌心，分三次由下往上轻拍按压至脸颊微润不流淌。',
        diagramType: 'pat',
        tip: '拍水时顺便带过下颌线与脖子。',
      },
      {
        title: '精华油掌心温热按压',
        duration: '2 分钟',
        desc: '取 2 滴修护精华油在掌心搓热，轻轻按压在颧骨与嘴周易干燥区。',
        diagramType: 'massage',
        tip: '由内向外提拉按压，避免拉扯眼周。',
      },
      {
        title: '面霜乳化封闭锁水',
        duration: '2 分钟',
        desc: '取黄豆大小面霜在指腹乳化变透明，点涂额头、两颊、鼻尖与下巴后轻柔推匀。',
        diagramType: 'mask',
        tip: '夜间可稍微加厚面颊用量。',
      },
    ],
  },
  {
    id: 'face-ca',
    domain: 'face',
    subCategory: '早C晚A',
    title: '新手温和版「早C晚A」抗初老公式',
    skinOrType: '耐受肌 / 暗沉熬夜肌',
    timeCost: '早 3 分 / 晚 5 分',
    coverImg: './images/care-face.jpg',
    summary: '早上维C抗氧化提亮+防晒，晚上低浓度A醇细腻毛孔，循序渐进建立耐受。',
    avoidTip: '切忌一开始就每天高浓度猛药叠加酸类，容易泛红脱皮。',
    bonusTip: '前期采用“用一休二”节奏，搭配 B5 或神经酰胺面霜打底更稳妥。',
    steps: [
      {
        title: '早间：维C精华提亮抗氧',
        duration: '1 分钟',
        desc: '早起温和洁面后涂抹 3-4 滴原型或衍生物维 C 精华，等待 30 秒吸收。',
        diagramType: 'pat',
        tip: '维 C 不怕光，但一定要配合防晒才不白涂！',
      },
      {
        title: '早间：足量防晒收尾',
        duration: '1 分钟',
        desc: '挤出约一元硬币大小防晒霜，分两层轻拍成膜，出门前 15 分钟完成。',
        diagramType: 'mask',
        tip: '耳朵后与脖子前侧别忘记防晒。',
      },
      {
        title: '晚间：舒缓打底缓冲',
        duration: '1 分钟',
        desc: '晚上先涂一层轻薄保湿乳液或 B5 精华，给皮肤铺一层保护垫。',
        diagramType: 'cleanse',
        tip: '眼周与鼻翼嘴角等薄弱处先涂润唇膏或眼霜隔离。',
      },
      {
        title: '晚间：绿豆大小 A 醇点涂',
        duration: '2 分钟',
        desc: '挤绿豆大小 A 醇乳液避开眼周均匀点涂全脸，初期每周 2-3 晚即可。',
        diagramType: 'massage',
        tip: '使用 A 醇后避免开大灯长时间看手机刺眼。',
      },
    ],
  },
  {
    id: 'face-pores',
    domain: 'face',
    subCategory: '黑头毛孔',
    title: '以油溶油去黑头与收敛毛孔指南',
    skinOrType: '混油皮 / 草莓鼻困扰',
    timeCost: '约 12 分钟',
    coverImg: './images/care-face.jpg',
    summary: '用荷荷巴油或卸妆油温和溶解脂栓，替代撕拉鼻贴，一周 1 次让鼻翼干干净净。',
    avoidTip: '千万不要用手硬挤或频繁用撕拉鼻贴，毛孔会越扯越大还易留红印。',
    bonusTip: '溶解完一定记得拍收敛舒缓水，把干净的毛孔口安抚好。',
    steps: [
      {
        title: '热毛巾微敷软化角栓',
        duration: '2 分钟',
        desc: '40°C 微热湿毛巾轻敷鼻头与下巴 1-2 分钟，帮助表层油脂微微松动。',
        diagramType: 'cleanse',
        tip: '温度不要太烫，温热舒适即可。',
      },
      {
        title: '植物油指腹打圈按摩',
        duration: '4 分钟',
        desc: '干手干脸涂 2 泵荷荷巴油或温和卸妆油，用无名指指腹在鼻翼细细打圈。',
        diagramType: 'massage',
        tip: '感觉指尖有小颗粒浮出时不要用力搓。',
      },
      {
        title: '少量温水彻底乳化冲洗',
        duration: '2 分钟',
        desc: '沾一点温水揉至变白乳化，再打圈 20 秒后用流动温水冲干净。',
        diagramType: 'pat',
        tip: '可选再用一点点泥膜敷 T 区 5 分钟。',
      },
      {
        title: '湿敷舒缓收敛锁水',
        duration: '4 分钟',
        desc: '用含金缕梅/积雪草的化妆水湿敷鼻翼 4 分钟，最后涂轻薄凝露。',
        diagramType: 'mask',
        tip: '每周最多 1 次，平时注意控油防晒即可。',
      },
    ],
  },

  // 头发护理
  {
    id: 'hair-oil',
    domain: 'hair',
    subCategory: '干枯修护',
    title: '发膜热敷+发油三段式绸缎护发',
    skinOrType: '烫染受损 / 毛躁炸毛',
    timeCost: '约 15 分钟',
    coverImg: './images/care-hair.jpg',
    summary: '洗发前先梳顺+涂油预护，洗后配合发膜包裹，吹干后发丝像绸缎一样顺滑有光泽。',
    avoidTip: '不要用毛巾大力搓揉湿发，毛鳞片张开时摩擦最容易断发分叉。',
    bonusTip: '发尾特别干时，可以在吹到七成干的时候抹 1 滴护发精油再吹干。',
    steps: [
      {
        title: '干发宽齿梳顺+发油预护',
        duration: '2 分钟',
        desc: '洗头前先用宽齿气囊梳从发尾向上梳通，发中至发尾抹少量护发素或精油保护。',
        diagramType: 'comb',
        tip: '这一步能减少洗头时打结掉发！',
      },
      {
        title: '洗发水搓泡只洗头皮',
        duration: '3 分钟',
        desc: '洗发水在掌心搓出丰富泡沫，只用指腹按摩头皮，靠冲洗水流带过发尾即可。',
        diagramType: 'cleanse',
        tip: '严禁用指甲抠抓头皮。',
      },
      {
        title: '挤干水分涂发膜包裹 5 分钟',
        duration: '6 分钟',
        desc: '用毛巾按压吸干发尾滴水，涂上发膜揉搓 30 秒，戴浴帽利用洗澡热气闷 5 分钟。',
        diagramType: 'mask',
        tip: '发膜避开头皮 5 厘米以上，防止贴头皮。',
      },
      {
        title: '顺毛鳞片吹风+发尾抹油',
        duration: '4 分钟',
        desc: '吹风机风口朝下顺着头发生长方向先吹干头皮，八成干时抹 1 滴山茶花油再冷风定型。',
        diagramType: 'blowdry',
        tip: '冷风收尾能瞬间让毛鳞片闭合发光✨',
      },
    ],
  },
  {
    id: 'hair-fluffy',
    domain: 'hair',
    subCategory: '控油蓬松',
    title: '高颅顶蓬松防贴头皮洗吹法',
    skinOrType: '细软塌 / 油性头皮',
    timeCost: '约 10 分钟',
    coverImg: './images/care-hair.jpg',
    summary: '通过分区起泡与逆向吹发根技巧，不用卷发棒也能轻松拥有 2 天不塌的高颅顶。',
    avoidTip: '护发素千万不要糊到头顶发根，否则吹干 2 小时就变油扁。',
    bonusTip: '吹完头顶可用鸭嘴夹在发缝两侧夹 3 分钟，定型超自然。',
    steps: [
      {
        title: '头皮重点两次清洁',
        duration: '3 分钟',
        desc: '第一遍快速洗去表面油脂，第二遍用指腹重点揉按耳后与后脑勺出油区。',
        diagramType: 'cleanse',
        tip: '水温控制在 37-39°C，过热反而刺激出油。',
      },
      {
        title: '护发素只涂耳朵以下',
        duration: '2 分钟',
        desc: '把所有头发拢到一侧肩膀，只在发尾涂一点轻盈型护发乳后彻底冲净。',
        diagramType: 'comb',
        tip: '冲到完全没有滑腻感为止。',
      },
      {
        title: '低头逆向吹蓬发根',
        duration: '3 分钟',
        desc: '先吹干发根！可把头发拨向反方向或低头把发根吹立起来。',
        diagramType: 'blowdry',
        tip: '风嘴距离头皮 15 厘米左右不断移动。',
      },
      {
        title: '冷风定型发缝高颅顶',
        duration: '2 分钟',
        desc: '把发缝 Z 字形划开，用手指抓起头顶一束发根，热风 5 秒 + 冷风 5 秒定型。',
        diagramType: 'pat',
        tip: '睡前把长发轻轻拨到枕头上沿，第二天依然蓬松！',
      },
    ],
  },
  {
    id: 'hair-antilos',
    domain: 'hair',
    subCategory: '防脱固发',
    title: '睡前头皮SPA与经络固发按摩',
    skinOrType: '熬夜掉发 / 压力型脱发',
    timeCost: '约 6 分钟',
    coverImg: './images/care-hair.jpg',
    summary: '结合檀木宽齿梳经络梳理与头皮精华按摩，放松紧绷头皮、改善毛囊微循环。',
    avoidTip: '长期把马尾扎太紧或每天同一个位置分缝，会造成牵引性掉发。',
    bonusTip: '搭配早睡（尽量 23:30 前入睡）与补充优质蛋白效果翻倍。',
    steps: [
      {
        title: '点涂头皮舒缓精华',
        duration: '1 分钟',
        desc: '沿着头顶发缝与两侧额角分 4 条线滴涂咖啡因或胜肽头皮精华。',
        diagramType: 'pat',
        tip: '干发状态下吸收更清爽。',
      },
      {
        title: '十指指腹“抓揉提拉”',
        duration: '2 分钟',
        desc: '用十指指腹贴紧头皮小幅度画圈，感觉头皮在跟着手指微微移动放松。',
        diagramType: 'massage',
        tip: '不要用指甲，重点按百会穴和太阳穴周围。',
      },
      {
        title: '木梳从前额轻梳至后颈',
        duration: '2 分钟',
        desc: '用圆头宽齿木梳轻轻从发际线梳向后脑勺 30 下，再从两侧向头顶梳理。',
        diagramType: 'comb',
        tip: '力度轻柔微热即可，非常助眠！',
      },
      {
        title: '经常变换分缝方向',
        duration: '1 分钟',
        desc: '每周换一次偏分或 Z 字分缝，减少紫外线和拉扯集中伤害同一排毛囊。',
        diagramType: 'blowdry',
        tip: '练古典舞时盘发不要扯太紧哦~',
      },
    ],
  },

  // 身体护理
  {
    id: 'body-glow',
    domain: 'body',
    subCategory: '美白保湿',
    title: '沐浴「以油养肤」牛奶滑嫩身体法',
    skinOrType: '鸡皮肤 / 干燥蛇皮腿',
    timeCost: '约 12 分钟',
    coverImg: './images/care-body.jpg',
    summary: '趁浴室还有水蒸气，将身体乳与几滴身体油混合涂抹，关节暗沉和干痒通通退散。',
    avoidTip: '不要每天用搓澡巾猛搓全身，也不要洗完澡吹干半小时后才涂身体乳。',
    bonusTip: '手肘、膝盖、脚踝可以每周用温和磨砂膏轻揉 1 次再厚敷乳液。',
    steps: [
      {
        title: '温和磨砂关节暗沉区',
        duration: '3 分钟',
        desc: '每周 1 次在手肘、膝盖和脚踝打湿后，用细盐或糖分磨砂膏轻柔画圈 30 秒冲净。',
        diagramType: 'scrub',
        tip: '前胸后背长痘时不要用颗粒太粗的磨砂膏。',
      },
      {
        title: '微温水冲淋不超时',
        duration: '4 分钟',
        desc: '洗澡水温控制在 38-40°C，时间 10 分钟左右，避免过热水温带走皮肤天然油脂。',
        diagramType: 'cleanse',
        tip: '沐浴露先在浴花上揉出泡沫再上身。',
      },
      {
        title: '3 分钟黄金涂乳时间',
        duration: '3 分钟',
        desc: '关水后用毛巾轻轻按干多余水珠，趁皮肤微湿、浴室还暖时立刻涂身体乳。',
        diagramType: 'lotion',
        tip: '可在身体乳里滴 2 滴甜杏仁油或荷荷巴油混合。',
      },
      {
        title: '由下往上涂抹+脚底保湿',
        duration: '2 分钟',
        desc: '从脚踝向大腿由下往上顺着推抹吸收，脚后跟厚涂一层穿纯棉睡袜更嫩滑。',
        diagramType: 'massage',
        tip: '换季穿睡衣再也不起静电和皮屑啦！',
      },
    ],
  },
  {
    id: 'body-neck',
    domain: 'body',
    subCategory: '颈部体态',
    title: '天鹅颈淡纹与香肩体态护理',
    skinOrType: '低头族 / 颈纹明显',
    timeCost: '约 7 分钟',
    coverImg: './images/care-body.jpg',
    summary: '配合古典舞沉肩拉长理念，用颈霜向上提拉按摩并拉伸斜方肌，拍照锁骨线条超好看。',
    avoidTip: '涂颈霜时不要从上往下扯着皮肤涂，会加重颈纹下垂感。',
    bonusTip: '擦脸剩下的精华和防晒，顺手带到脖子和锁骨最省心！',
    steps: [
      {
        title: '颈部防晒与温和卸除',
        duration: '1 分钟',
        desc: '白天脖子一定要涂防晒，晚上洗澡时用洁面泡沫顺带把脖子前侧洗干净。',
        diagramType: 'cleanse',
        tip: '脖子老得快很大原因是忽略了防晒。',
      },
      {
        title: '颈霜由锁骨向上提拉',
        duration: '2 分钟',
        desc: '取适量颈霜或滋润面霜，仰起头从锁骨向着下巴方向交替向上推抚 15 次。',
        diagramType: 'lotion',
        tip: '用指腹或四指指节轻推，不要用力拉扯喉结位置。',
      },
      {
        title: '按揉锁骨窝与胸锁乳突肌',
        duration: '2 分钟',
        desc: '头向一侧转，用指腹轻轻捏揉斜着突出的那条肌肉，缓解低头看手机僵硬。',
        diagramType: 'massage',
        tip: '左右各揉 1 分钟，配合深呼吸沉肩。',
      },
      {
        title: '靠墙站立 2 分钟开肩',
        duration: '2 分钟',
        desc: '脚跟、臀部、肩胛骨、后脑勺轻贴墙面，双肩下沉，感受脖子自然拉长。',
        diagramType: 'pat',
        tip: '和「古典舞身韵」里的沉肩立腰动作刚好相通哦~',
      },
    ],
  },
  {
    id: 'body-footbath',
    domain: 'body',
    subCategory: '睡前足浴',
    title: '睡前 15 分钟暖身助眠泡脚仪式',
    skinOrType: '手脚冰凉 / 易水肿难入睡',
    timeCost: '约 15 分钟',
    coverImg: './images/care-body.jpg',
    summary: '40°C 温水泡脚至微微发汗，按揉三阴交和涌泉穴，直接帮你的苹果睡眠评分冲上 90+。',
    avoidTip: '不要用滚烫的水泡到大汗淋漓，也不要刚吃饱饭立刻泡脚。',
    bonusTip: '泡完 30 分钟后体温微降正好产生困意，躺下入睡超快！',
    steps: [
      {
        title: '调好 40°C 温水没过脚踝',
        duration: '2 分钟',
        desc: '水位尽量没过脚踝上四指（三阴交穴），可丢一小包艾草或生姜泡脚包。',
        diagramType: 'scrub',
        tip: '感到温热舒适不烫脚最合适。',
      },
      {
        title: '静坐泡脚+喝半杯温水',
        duration: '10 分钟',
        desc: '期间听一段轻音乐闭目养神，背部微微发热即可，不要超过 20 分钟。',
        diagramType: 'cleanse',
        tip: '泡到额头微微潮润就好，切忌大汗耗气。',
      },
      {
        title: '擦干按揉涌泉穴与小腿',
        duration: '2 分钟',
        desc: '擦干后用护足霜顺便按揉脚底前 1/3 凹陷处（涌泉穴）及小腿肚，缓解练舞酸胀。',
        diagramType: 'massage',
        tip: '由脚踝向膝盖方向推按小腿特别消水肿！',
      },
      {
        title: '穿上宽松袜子准备入睡',
        duration: '1 分钟',
        desc: '趁脚底暖呼呼时上床盖好被子，把手机放到枕边之外，开启好梦模式~',
        diagramType: 'lotion',
        tip: '明天起床去「苹果睡眠评分」看看分数有没有涨！',
      },
    ],
  },
];
