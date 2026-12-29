import pickle, json, os, re, collections
from hetero import H
from extra import CONF
entries,slist,f2l=pickle.load(open("data/dict.pkl","rb"))
us=json.load(open("data/us_gold.json")); gb=json.load(open("data/gb_gold.json"))
uss=json.load(open("data/us_silver.json")); gbs=json.load(open("data/gb_silver.json"))
cmu={}
for l in open("data/cmudict.dict",encoding="utf-8"):
    l=l.split("#")[0].strip()
    if not l: continue
    w,*ph=l.split()
    w=re.sub(r"\(\d+\)$","",w)
    cmu.setdefault(w,[]).append(ph)
brit={}
for l in open("data/britfone.csv",encoding="utf-8"):
    if "," not in l: continue
    w,ph=l.rsplit(",",1)
    w=re.sub(r"\(\d+\)$","",w.strip()).lower()
    brit.setdefault(w,[]).append(ph.split())

ARPA={"AA":"ɑ","AE":"æ","AH":"ʌ","AO":"ɔ","AW":"W","AY":"I","EH":"ɛ","ER":"ɜɹ","EY":"A","IH":"ɪ","IY":"i","OW":"O","OY":"Y","UH":"ʊ","UW":"u",
"B":"b","CH":"ʧ","D":"d","DH":"ð","F":"f","G":"ɡ","HH":"h","JH":"ʤ","K":"k","L":"l","M":"m","N":"n","NG":"ŋ","P":"p","R":"ɹ","S":"s","SH":"ʃ","T":"t","TH":"θ","V":"v","W":"w","Y":"j","Z":"z","ZH":"ʒ"}
def cmu2m(ph):
    s=""
    for p in ph:
        m=re.match(r"([A-Z]+)(\d)?",p); b,st=m.group(1),m.group(2)
        x=ARPA[b]
        if st=="0" and b=="AH": x="ə"
        if st=="0" and b=="ER": x="əɹ"
        if st=="1": s+="ˈ"
        if st=="2": s+="ˌ"
        s+=x
    return s
BR={"iː":"iː","ɪ":"ɪ","ɛ":"ɛ","æ":"a","ɑː":"ɑː","ɒ":"ɒ","ɔː":"ɔː","ʊ":"ʊ","uː":"uː","ɐ":"ʌ","ɜː":"ɜː","ə":"ə","eɪ":"A","aɪ":"I","ɔɪ":"Y","əʊ":"Q","aʊ":"W","ɪə":"ɪə","ɛə":"ɛː","ʊə":"ʊə","tʃ":"ʧ","dʒ":"ʤ","i":"i","u":"u","ʌ":"ʌ","e":"ɛ"}
def br2m(ph):
    s=""
    for p in ph:
        st=""
        if p[0] in "ˈˌ": st=p[0]; p=p[1:]
        x=BR.get(p,p)
        s+=st+x
    return s

def pron(w, gold, silver, fb, conv):
    g=gold.get(w)
    if g is None and w.capitalize() in gold and w in ("internet","monday","tuesday","wednesday","thursday","friday","saturday","sunday","january","february","march","april","may","june","july","august","september","october","november","december","china","english","chinese","america","american","christmas","i"):
        g=gold[w.capitalize()]
    if isinstance(g,str): return g, "m"
    if isinstance(g,dict):
        d={k:v for k,v in g.items() if v}
        if "None" in d:
            d["DEFAULT"]=d.pop("None")
        vals=set(d.values())
        if len(vals)==1: return d["DEFAULT"], "m"
        return d, "m"
    if w in fb: return conv(fb[w][0]), "f"
    s=silver.get(w)
    if isinstance(s,dict): s=s.get("DEFAULT")
    if s: return s, "s"
    return None, None
OUT="../app/public/data"; os.makedirs(OUT+"/d",exist_ok=True)
def g(w):
    e=entries.get(w); return e["t"][0][1] if e else ""
def gp(w,p):
    e=entries.get(w)
    if not e: return ""
    for q,m in e["t"]:
        if q==p: return m
    return ""
def first(m): return m.split("，")[0]
conf=collections.defaultdict(list)
for l in CONF.strip().splitlines():
    a,b,n=l.split("|")
    if a in entries and b in entries:
        conf[a].append([b,n])
        if not any(x[0]==a for x in conf[b]): conf[b].append([a,g(a)])
ROOTS = {
"transport":"trans-（跨越）+ port（搬运）→ 运输","import":"im-（进入）+ port（搬运）→ 进口","export":"ex-（向外）+ port（搬运）→ 出口","portable":"port（搬运）+ -able（能够）→ 便携的","support":"sup-（在下面）+ port（承载）→ 支持",
"inspect":"in-（向里）+ spect（看）→ 检查","respect":"re-（再）+ spect（看）→ 尊敬","prospect":"pro-（向前）+ spect（看）→ 前景","spectator":"spect（看）+ -ator（人）→ 观众","expect":"ex-（向外）+ (s)pect（看）→ 期待",
"telephone":"tele-（远）+ phone（声音）→ 电话","television":"tele-（远）+ vision（视觉）→ 电视","telescope":"tele-（远）+ scope（看）→ 望远镜","microphone":"micro-（微小）+ phone（声音）→ 麦克风",
"biology":"bio-（生命）+ -logy（学科）→ 生物学","biography":"bio-（生命）+ -graphy（书写）→ 传记","geography":"geo-（大地）+ -graphy（书写）→ 地理","geology":"geo-（大地）+ -logy（学科）→ 地质学","psychology":"psycho-（心理）+ -logy（学科）→ 心理学",
"autograph":"auto-（自己）+ graph（写）→ 亲笔签名","photograph":"photo-（光）+ graph（写）→ 照片",
"predict":"pre-（预先）+ dict（说）→ 预言","contradict":"contra-（相反）+ dict（说）→ 反驳","dictionary":"dict（说）→ 词典",
"visible":"vis（看）+ -ible（能够）→ 可见的","invisible":"in-（不）+ visible（可见的）→ 看不见的","vision":"vis（看）+ -ion（名词后缀）→ 视力；视野",
"audience":"audi（听）+ -ence（名词后缀）→ 听众","audible":"aud（听）+ -ible（能够）→ 听得见的",
"international":"inter-（在……之间）+ national（国家的）→ 国际的","interact":"inter-（相互）+ act（作用）→ 互动","internet":"inter-（在……之间）+ net（网）→ 互联网",
"subway":"sub-（在下面）+ way（路）→ 地铁","submarine":"sub-（在下面）+ marine（海的）→ 潜艇",
"bicycle":"bi-（二）+ cycle（轮）→ 自行车","recycle":"re-（再）+ cycle（循环）→ 回收利用",
"preface":"pre-（在前）+ face → 序言","preview":"pre-（预先）+ view（看）→ 预览","prehistoric":"pre-（在……之前）+ historic（历史的）→ 史前的",
"postwar":"post-（在……之后）+ war（战争）→ 战后的",
"thermometer":"thermo-（热）+ meter（测量）→ 温度计","kilometer":"kilo-（千）+ meter（米）→ 千米","centimeter":"centi-（百分之一）+ meter（米）→ 厘米",
"astronaut":"astro-（星）+ naut（航行者）→ 宇航员","astronomy":"astro-（星）+ -nomy（法则）→ 天文学",
"democracy":"demo-（人民）+ -cracy（统治）→ 民主",
"manual":"manu（手）+ -al → 手工的；手册","manuscript":"manu（手）+ script（写）→ 手稿",
"describe":"de-（下）+ scribe（写）→ 描写","prescribe":"pre-（预先）+ scribe（写）→ 开处方；规定",
"construct":"con-（一起）+ struct（建造）→ 建造","structure":"struct（建造）+ -ure → 结构","destruction":"de-（去除）+ struct（建造）+ -ion → 破坏",
"attract":"at-（向）+ tract（拉）→ 吸引","extract":"ex-（出）+ tract（拉）→ 提取","tractor":"tract（拉）+ -or（物）→ 拖拉机",
"reject":"re-（回）+ ject（扔）→ 拒绝","inject":"in-（进入）+ ject（扔）→ 注射","project":"pro-（向前）+ ject（扔）→ 投射；项目",
"reduce":"re-（回）+ duce（引导）→ 减少","introduce":"intro-（向内）+ duce（引导）→ 介绍；引入","produce":"pro-（向前）+ duce（引导）→ 生产",
"conduct":"con-（一起）+ duct（引导）→ 引导；进行",
"transmit":"trans-（跨越）+ mit（送）→ 传送","emit":"e-（出）+ mit（送）→ 发出","submit":"sub-（在下）+ mit（送）→ 提交；屈服",
"expand":"ex-（向外）+ pand（展开）→ 扩大","exclude":"ex-（外）+ clude（关）→ 排除","include":"in-（内）+ clude（关）→ 包括","conclude":"con-（完全）+ clude（关）→ 结束；得出结论",
"immigrate":"im-（进入）+ migrate（迁移）→ 移入","emigrate":"e-（出）+ migrate（迁移）→ 移出",
"survive":"sur-（超过）+ vive（活）→ 幸存","revive":"re-（再）+ vive（活）→ 复兴","vivid":"viv（活）+ -id → 生动的",
"uniform":"uni-（一）+ form（形式）→ 制服；统一的","transform":"trans-（转变）+ form（形式）→ 改变","reform":"re-（再）+ form（形成）→ 改革",
"progress":"pro-（向前）+ gress（走）→ 进步","congress":"con-（一起）+ gress（走）→ 国会；代表大会",
"prevent":"pre-（预先）+ vent（来）→ 阻止","invent":"in-（进入）+ vent（来）→ 发明","event":"e-（出）+ vent（来）→ 事件",
"annual":"annu（年）+ -al → 每年的","anniversary":"anni（年）+ vers（转）→ 周年纪念",
"century":"cent（百）→ 世纪","percent":"per（每）+ cent（百）→ 百分之",
"triangle":"tri-（三）+ angle（角）→ 三角形","rectangle":"rect（直）+ angle（角）→ 长方形",
"monologue":"mono-（单一）+ logue（说）→ 独白","dialogue":"dia-（穿过）+ logue（说）→ 对话",
"sympathy":"sym-（共同）+ pathy（感受）→ 同情","symphony":"sym-（共同）+ phony（声音）→ 交响乐",
"benefit":"bene-（好）+ fit（做）→ 益处","beneficial":"bene-（好）+ fic（做）+ -ial → 有益的",
"manufacture":"manu（手）+ fact（做）+ -ure → 制造","factory":"fact（做）+ -ory（场所）→ 工厂",
"credulous":"cred（相信）→ 轻信的","incredible":"in-（不）+ cred（相信）+ -ible → 难以置信的",
"interrupt":"inter-（在中间）+ rupt（断）→ 打断","erupt":"e-（出）+ rupt（断）→ 爆发","bankrupt":"bank（银行）+ rupt（断）→ 破产的",
"select":"se-（分开）+ lect（挑选）→ 选择","collect":"col-（一起）+ lect（挑选）→ 收集","elect":"e-（出）+ lect（挑选）→ 选举",
"reflect":"re-（回）+ flect（弯）→ 反射；反映","flexible":"flex（弯）+ -ible → 灵活的",
"compress":"com-（一起）+ press（压）→ 压缩","express":"ex-（出）+ press（压）→ 表达","impress":"im-（进入）+ press（压）→ 留下印象","depress":"de-（向下）+ press（压）→ 使沮丧",
"oppose":"op-（相对）+ pose（放）→ 反对","compose":"com-（一起）+ pose（放）→ 组成；创作","expose":"ex-（外）+ pose（放）→ 暴露","propose":"pro-（向前）+ pose（放）→ 提议",
"contain":"con-（一起）+ tain（持有）→ 包含","maintain":"main（手）+ tain（持有）→ 维持","retain":"re-（回）+ tain（持有）→ 保留","obtain":"ob- + tain（持有）→ 获得",
"connect":"con-（一起）+ nect（绑）→ 连接",
"assist":"as-（在旁）+ sist（站）→ 协助","resist":"re-（反）+ sist（站）→ 抵抗","insist":"in-（在上）+ sist（站）→ 坚持","consist":"con-（一起）+ sist（站）→ 由……组成","persist":"per-（贯穿）+ sist（站）→ 坚持不懈",
"descend":"de-（向下）+ scend（爬）→ 下降","ascend":"a-（向）+ scend（爬）→ 上升",
"precede":"pre-（在前）+ cede（走）→ 先于","proceed":"pro-（向前）+ ceed（走）→ 继续前进","exceed":"ex-（超出）+ ceed（走）→ 超过","succeed":"suc-（随后）+ ceed（走）→ 成功；继任",
"recede":"re-（回）+ cede（走）→ 后退",
"local":"loc（地方）+ -al → 当地的","locate":"loc（地方）+ -ate → 位于；找出",
"popular":"popul（人民）+ -ar → 流行的","population":"popul（人民）+ -ation → 人口",
"social":"soci（同伴）+ -al → 社会的","society":"soci（同伴）+ -ety → 社会",
"temporary":"tempor（时间）+ -ary → 暂时的","contemporary":"con-（共同）+ tempor（时间）+ -ary → 当代的",
"terminal":"termin（终点）+ -al → 终点站；末端的","determine":"de- + termine（界限）→ 决定",
"vocabulary":"voc（声音）→ 词汇","vocal":"voc（声音）+ -al → 嗓音的",
"accident":"ac-（向）+ cid（落下）+ -ent → 事故","incident":"in-（在上）+ cid（落下）+ -ent → 事件",
"decide":"de-（离开）+ cide（切）→ 决定","precise":"pre-（在前）+ cise（切）→ 精确的","concise":"con- + cise（切）→ 简明的",
"confident":"con-（完全）+ fid（信任）+ -ent → 自信的",
"define":"de- + fine（界限）→ 下定义","final":"fin（结束）+ -al → 最后的","finish":"fin（结束）+ -ish → 完成","infinite":"in-（无）+ finite（有限的）→ 无限的",
"graduate":"grad（等级）+ -uate → 毕业","gradual":"grad（等级）+ -ual → 逐渐的",
"junior":"jun（年轻）→ 年少的","senior":"sen（年长）→ 年长的",
"liberty":"liber（自由）+ -ty → 自由","liberal":"liber（自由）+ -al → 自由的；开明的",
"memory":"memor（记忆）+ -y → 记忆","memorial":"memor（记忆）+ -ial → 纪念碑",
"minimum":"mini（小）→ 最小值","maximum":"maxi（大）→ 最大值","minor":"min（小）→ 较小的","major":"maj（大）→ 主要的",
"mobile":"mob（移动）+ -ile → 可移动的","automobile":"auto-（自己）+ mobile（移动的）→ 汽车",
"native":"nat（出生）+ -ive → 本地的","nature":"nat（出生）+ -ure → 自然",
"novel":"nov（新）→ 小说；新颖的","innovate":"in- + nov（新）+ -ate → 创新",
"numerous":"numer（数）+ -ous → 众多的",
"operate":"oper（工作）+ -ate → 操作","cooperate":"co-（共同）+ operate（工作）→ 合作",
"ordinary":"ordin（秩序）+ -ary → 普通的","extraordinary":"extra-（超出）+ ordinary（普通的）→ 非凡的",
"patient":"pati（忍受）+ -ent → 有耐心的；病人","passion":"pass（感受）+ -ion → 激情",
"pedestrian":"ped（脚）→ 行人","pedal":"ped（脚）+ -al → 踏板",
"depend":"de-（向下）+ pend（悬挂）→ 依靠","independent":"in-（不）+ dependent（依靠的）→ 独立的","suspend":"sus-（在下）+ pend（悬挂）→ 悬挂；暂停",
"compete":"com-（一起）+ pete（追求）→ 竞争","appetite":"ap-（向）+ pet（追求）→ 食欲",
"philosophy":"philo-（爱）+ sophy（智慧）→ 哲学",
"complete":"com-（完全）+ plete（填满）→ 完成","supplement":"sup-（在下）+ ple（填满）+ -ment → 补充",
"imply":"im-（在内）+ ply（折叠）→ 暗示","reply":"re-（回）+ ply（折叠）→ 回答","apply":"ap-（向）+ ply（折叠）→ 应用；申请","supply":"sup-（在下）+ ply → 供应",
"primary":"prim（第一）+ -ary → 首要的；初级的","primitive":"prim（第一）→ 原始的",
"private":"priv（个人的）+ -ate → 私人的",
"prove":"prov（检验）→ 证明","approve":"ap- + prove（认可）→ 批准","improve":"im- + prove → 改善",
"public":"publ（公众）→ 公共的","publish":"publ（公众）+ -ish → 出版",
"quality":"qual（性质）+ -ity → 质量","quantity":"quant（多少）+ -ity → 数量",
"question":"quest（寻求）+ -ion → 问题","request":"re- + quest（寻求）→ 请求","require":"re- + quire（寻求）→ 需要","acquire":"ac- + quire（寻求）→ 获得","inquire":"in- + quire（寻求）→ 询问",
"rapid":"rap（夺取）→ 迅速的",
"correct":"cor-（完全）+ rect（直）→ 正确的；改正","direct":"di- + rect（直）→ 直接的；指导","erect":"e-（出）+ rect（直）→ 竖立",
"regular":"reg（规则）+ -ular → 有规律的","regulate":"reg（规则）+ -ulate → 管理；调节",
"arrive":"ar-（到）+ rive（岸）→ 到达",
"rural":"rur（乡村）+ -al → 乡村的","urban":"urb（城市）+ -an → 城市的","suburb":"sub-（靠近）+ urb（城市）→ 郊区",
"science":"sci（知道）+ -ence → 科学","conscious":"con- + sci（知道）+ -ous → 有意识的",
"section":"sect（切）+ -ion → 部分","insect":"in-（进入）+ sect（切）→ 昆虫",
"sense":"sens（感觉）→ 感觉","sensitive":"sens（感觉）+ -itive → 敏感的","consent":"con-（共同）+ sent（感觉）→ 同意",
"sequence":"sequ（跟随）+ -ence → 顺序","consequence":"con- + sequence（跟随）→ 后果",
"serve":"serv（服务）→ 服务","observe":"ob- + serve（看守）→ 观察；遵守","preserve":"pre-（预先）+ serve（保持）→ 保存","reserve":"re-（回）+ serve（保持）→ 保留；预订","conserve":"con- + serve（保持）→ 保护",
"sign":"sign（标记）→ 标志；签名","signal":"sign（标记）+ -al → 信号","design":"de- + sign（标记）→ 设计","assign":"as- + sign（标记）→ 分配","resign":"re- + sign（签署）→ 辞职",
"similar":"simil（相同）+ -ar → 相似的","simulate":"simul（相同）+ -ate → 模拟",
"solve":"solv（松开）→ 解决","resolve":"re- + solve（松开）→ 解决；决心","dissolve":"dis-（分开）+ solve（松开）→ 溶解",
"special":"speci（种类）+ -al → 特别的","specific":"speci（种类）+ -fic → 具体的",
"inspire":"in-（进入）+ spire（呼吸）→ 鼓舞","expire":"ex-（出）+ (s)pire（呼吸）→ 到期",
"stable":"sta（站）+ -ble → 稳定的","station":"sta（站）+ -tion → 车站","status":"stat（站）→ 地位","establish":"stabl（站稳）→ 建立",
"distant":"di-（分开）+ stant（站）→ 遥远的","constant":"con-（一起）+ stant（站）→ 不变的","instant":"in-（在上）+ stant（站）→ 立即的；瞬间",
"strict":"strict（拉紧）→ 严格的","restrict":"re-（回）+ strict（拉紧）→ 限制","district":"di- + strict → 地区",
"assume":"as-（向）+ sume（拿）→ 假定；承担","consume":"con-（完全）+ sume（拿）→ 消耗","resume":"re-（再）+ sume（拿）→ 重新开始",
"contact":"con-（一起）+ tact（接触）→ 接触","intact":"in-（未）+ tact（接触）→ 完好无损的",
"attend":"at-（向）+ tend（伸展）→ 出席","extend":"ex-（向外）+ tend（伸展）→ 延伸","intend":"in-（向）+ tend（伸展）→ 打算","pretend":"pre-（在前）+ tend（伸展）→ 假装","tend":"tend（伸展）→ 倾向于",
"territory":"terr（土地）+ -itory → 领土",
"context":"con-（一起）+ text（编织）→ 上下文","textile":"text（编织）+ -ile → 纺织品",
"tolerate":"toler（忍受）+ -ate → 容忍",
"tradition":"tra-（跨越）+ dit（给）+ -ion → 传统",
"contribute":"con-（一起）+ tribute（给予）→ 贡献","distribute":"dis-（分开）+ tribute（给予）→ 分配","attribute":"at-（向）+ tribute（给予）→ 归因于",
"disturb":"dis-（分开）+ turb（搅动）→ 打扰",
"unite":"uni（一）+ -te → 联合","unique":"uni（一）+ -que → 独特的","universe":"uni-（一）+ verse（转）→ 宇宙","university":"univers（整体）+ -ity → 大学",
"use":"","usual":"us（使用）+ -ual → 通常的","abuse":"ab-（偏离）+ use（使用）→ 滥用",
"vacant":"vac（空）+ -ant → 空着的","vacation":"vac（空）+ -ation → 假期","vacuum":"vacu（空）→ 真空",
"invade":"in-（进入）+ vade（走）→ 入侵",
"valid":"val（强壮）+ -id → 有效的","value":"val（价值）→ 价值","evaluate":"e-（出）+ valu（价值）+ -ate → 评估",
"various":"vari（变化）+ -ous → 各种各样的","vary":"vari（变化）→ 变化",
"vehicle":"veh（运送）+ -icle → 车辆",
"convenient":"con-（一起）+ veni（来）+ -ent → 方便的","adventure":"ad-（向）+ vent（来）+ -ure → 冒险","convention":"con-（一起）+ vent（来）+ -ion → 惯例；大会",
"convert":"con-（完全）+ vert（转）→ 转变","reverse":"re-（回）+ verse（转）→ 颠倒","diverse":"di-（分开）+ verse（转）→ 多样的","version":"vers（转）+ -ion → 版本",
"victory":"vict（征服）+ -ory → 胜利","convince":"con-（完全）+ vince（征服）→ 说服",
"provide":"pro-（向前）+ vide（看）→ 提供","evident":"e-（出）+ vid（看）+ -ent → 明显的","video":"vide（看）→ 视频","revise":"re-（再）+ vise（看）→ 修订","supervise":"super-（在上）+ vise（看）→ 监督",
"vital":"vit（生命）+ -al → 至关重要的","vitamin":"vit（生命）+ amin（胺）→ 维生素",
"advocate":"ad-（向）+ voc（声音）+ -ate → 提倡","provoke":"pro-（向前）+ voke（呼唤）→ 激怒",
"volume":"volu（卷）→ 卷；体积；音量","involve":"in-（进入）+ volve（卷）→ 涉及","evolve":"e-（出）+ volve（卷）→ 进化","revolution":"re-（回）+ volu（转）+ -tion → 革命",
"volunteer":"volunt（意愿）+ -eer（人）→ 志愿者",
"abandon":"",
"airline":"air（空中）+ line（航线）→ 航空公司",
"classroom":"class（课）+ room（房间）→ 教室","homework":"home（家）+ work（作业）→ 家庭作业","weekend":"week（周）+ end（末尾）→ 周末","airport":"air（空中）+ port（港口）→ 机场","railway":"rail（铁轨）+ way（路）→ 铁路","sunrise":"sun（太阳）+ rise（升起）→ 日出","sunset":"sun（太阳）+ set（落下）→ 日落","earthquake":"earth（大地）+ quake（震动）→ 地震","raincoat":"rain（雨）+ coat（外套）→ 雨衣","bookstore":"book（书）+ store（商店）→ 书店","bedroom":"bed（床）+ room（房间）→ 卧室","bathroom":"bath（洗澡）+ room（房间）→ 浴室","football":"foot（脚）+ ball（球）→ 足球","basketball":"basket（篮子）+ ball（球）→ 篮球","newspaper":"news（新闻）+ paper（纸）→ 报纸","playground":"play（玩）+ ground（场地）→ 操场","sunshine":"sun（太阳）+ shine（照耀）→ 阳光","waterfall":"water（水）+ fall（落下）→ 瀑布","headache":"head（头）+ ache（痛）→ 头痛","toothache":"tooth（牙）+ ache（痛）→ 牙痛","housework":"house（房子）+ work（工作）→ 家务","lifetime":"life（生命）+ time（时间）→ 一生","outside":"out（外）+ side（边）→ 外面","inside":"in（内）+ side（边）→ 里面","everyone":"every（每个）+ one（人）→ 每个人","someone":"some（某个）+ one（人）→ 某人","something":"some（某个）+ thing（东西）→ 某物","anything":"any（任何）+ thing（东西）→ 任何事物","everything":"every（每个）+ thing（东西）→ 一切","nothing":"no（没有）+ thing（东西）→ 没有什么","sometimes":"some（一些）+ times（次数）→ 有时","however":"how（如何）+ ever（无论）→ 然而","whatever":"what（什么）+ ever（无论）→ 无论什么","whenever":"when（何时）+ ever（无论）→ 无论何时","wherever":"where（哪里）+ ever（无论）→ 无论哪里","whoever":"who（谁）+ ever（无论）→ 无论谁","background":"back（背后）+ ground（地面）→ 背景","underline":"under（在下面）+ line（线）→ 在下面画线；强调","underground":"under（在下面）+ ground（地面）→ 地下的","overcome":"over（越过）+ come（来）→ 克服","overlook":"over（在上面）+ look（看）→ 俯瞰；忽视","overseas":"over（越过）+ seas（海）→ 海外的","outline":"out（外）+ line（线）→ 轮廓；大纲","outcome":"out（出）+ come（来）→ 结果","output":"out（出）+ put（放）→ 产量；输出","input":"in（入）+ put（放）→ 输入","income":"in（入）+ come（来）→ 收入","update":"up（向上）+ date（日期）→ 更新","download":"down（向下）+ load（装载）→ 下载","upload":"up（向上）+ load（装载）→ 上传","online":"on（在……上）+ line（线）→ 在线的","website":"web（网）+ site（地点）→ 网站","software":"soft（软的）+ ware（制品）→ 软件","hardware":"hard（硬的）+ ware（制品）→ 硬件","keyboard":"key（键）+ board（板）→ 键盘","network":"net（网）+ work（作品）→ 网络","password":"pass（通过）+ word（词）→ 密码","feedback":"feed（喂）+ back（回）→ 反馈","deadline":"dead（死）+ line（线）→ 截止日期","highlight":"high（高）+ light（光）→ 突出；亮点","lifestyle":"life（生活）+ style（风格）→ 生活方式","worldwide":"world（世界）+ wide（宽的）→ 全世界的","nationwide":"nation（国家）+ wide（宽的）→ 全国性的","meanwhile":"mean（中间的）+ while（一段时间）→ 与此同时","otherwise":"other（其他）+ wise（方式）→ 否则","likewise":"like（相同）+ wise（方式）→ 同样地","furthermore":"further（进一步）+ more（更多）→ 此外","moreover":"more（更多）+ over（在上）→ 而且","nevertheless":"never（从不）+ the + less（更少）→ 然而","therefore":"there + fore → 因此","throughout":"through（穿过）+ out（全部）→ 贯穿","within":"with + in（内）→ 在……之内","without":"with + out（外）→ 没有","upon":"up + on → 在……上","into":"in + to → 进入","onto":"on + to → 到……上","cannot":"can（能）+ not（不）→ 不能","maybe":"may（可能）+ be（是）→ 也许","perhaps":"per（凭）+ haps（运气）→ 也许","indeed":"in + deed（行为）→ 确实","instead":"in + stead（位置）→ 代替","altogether":"all（全部）+ together（一起）→ 总共","already":"all（全部）+ ready（准备好的）→ 已经","always":"all（全部）+ ways（路）→ 总是","almost":"all（全部）+ most（大多数）→ 几乎","although":"all + though（虽然）→ 虽然","also":"all + so（如此）→ 也",
}
KEEP=set(["transport","import","export","portable","inspect","spectator","telescope","telephone","television","microphone","biology","biography","geography","geology","psychology","autograph","photograph","predict","contradict","visible","invisible","vision","audience","audible","international","interact","internet","subway","submarine","bicycle","recycle","preview","prehistoric","postwar","thermometer","kilometer","centimeter","astronaut","astronomy","democracy","manuscript","immigrate","emigrate","survive","revive","triangle","rectangle","philosophy","incredible","infinite","independent","cooperate","extraordinary","supervise","automobile","airline","classroom","homework","weekend","airport","railway","sunrise","sunset","earthquake","raincoat","bookstore","bedroom","bathroom","football","basketball","newspaper","playground","sunshine","waterfall","headache","toothache","housework","underline","underground","overseas","keyboard","website","lifestyle","worldwide","nationwide","percent","progress","exclude","include","transmit","monologue","sympathy","symphony","uniform","transform","reform","vivid","construct","structure","destruction","attract","extract","tractor","reject","inject","interrupt","erupt","reflect","flexible","compress","annual","anniversary","suburb","revise","video","vital","vacant","vacation","invade","evaluate","convert","reverse","diverse","victory","convince","involve","evolve","volunteer","contact","intact","restrict","extend","territory","textile","contribute","distribute","disturb","universe","abuse","consume","resume","preserve","reserve","conserve","dissolve","inspire","expire","descend","ascend","exceed","proceed","precede","locate","local","population","popular","temporary","contemporary","terminal","final","finish","gradual","graduate","liberty","memory","memorial","mobile","native","innovate","numerous","operate","science","conscious","section","insect","sensitive","sequence","consequence","signal","similar","simulate","stable","distant","constant","intend","context","various","evident","depress","expose","oppose","resist","insist","persist","urban","rural","valid"])
ROOTS={k:v for k,v in ROOTS.items() if k in KEEP and v}

for l in open("affix.txt",encoding="utf-8"):
    k,v=l.rstrip("\n").split("|",1)
    ROOTS.setdefault(k,v)
def one(w, acc):
    gold,silver,fb,conv=(us,uss,cmu,cmu2m) if acc=="us" else (gb,gbs,brit,br2m)
    p,_=pron(w,gold,silver,fb,conv)
    if p is None:
        for alt in (w.capitalize(), w.upper()):
            if alt in gold:
                p,_=pron(alt,gold,silver,fb,conv); break
    if isinstance(p,dict): p=p.get("DEFAULT")
    return p
BADS={i for i,s in enumerate(slist) if re.search(r"\b(farted|urinated|corsets|proletarians|actuated|begrudged)\b",s[0],re.I)}
out={}
for w,e in entries.items():
    o=dict(e)
    if o.get('e') and o['e'][0] in BADS: del o['e']
    if "d" in o:
        o["d"]=[[d,g(d)] for d in o["d"] if g(d)]
        if not o["d"]: del o["d"]
    if w in conf: o["f"]=conf[w][:3]
    if w in ROOTS: o["m"]=ROOTS[w]
    if w in H: o["h"]=[{"id":i,"pos":p,"label":l,"kw":k,"us":u,"uk":b} for i,p,l,k,u,b in H[w]]
    if o.pop("p",None):
        parts=w.split(); srcs=""
        for key,acc in (("u","us"),("b","uk")):
            ps=[one(p,acc) for p in parts]
            if all(ps): o[key]=" ".join(ps); srcs+="p"
            else: srcs+="-"
        o["ps"]=srcs
    out[w]=o
shards=collections.defaultdict(dict)
for w,o in out.items():
    c=w[0] if "a"<=w[0]<="z" else "_"
    shards[c][w]=o
for f in os.listdir(OUT+"/d"): os.remove(OUT+"/d/"+f)
for c,d in shards.items():
    json.dump(d,open(f"{OUT}/d/{c}.json","w"),ensure_ascii=False,separators=(",",":"))
words=sorted([w for w in out if " " not in w], key=lambda w:(out[w].get("r",99999),w))+sorted(w for w in out if " " in w)
forms={f:l for f,l in f2l.items() if f!=l and f not in out and l in out}
json.dump({"words":"\n".join(words),"forms":forms,"shards":sorted(shards)},open(OUT+"/index.json","w"),ensure_ascii=False,separators=(",",":"))
json.dump(slist,open(OUT+"/sentences.json","w"),ensure_ascii=False,separators=(",",":"))
print(len(out), "m",sum(1 for o in out.values() if "m" in o), "f",sum(1 for o in out.values() if "f" in o), "h",sum(1 for o in out.values() if "h" in o))
sw=set()
for s in slist:
    for t in re.findall(r"[A-Za-z]+(?:'[A-Za-z]+)?",s[0]): sw.add(t.lower())
need=set(sw)|{f for f,l in forms.items() if out[l].get('r',99999)<8000 or any(t in out[l].get('g','').split() for t in ('zk','gk','cet4'))}
lex={}
def get(w,acc):
    o=out.get(w)
    k="u" if acc=="us" else "b"
    if o and o.get(k):
        v=o[k]; return v if isinstance(v,str) else v.get("DEFAULT")
    p=one(w,acc)
    if p: return p
    if w.endswith("'s"):
        b=get(w[:-2],acc)
        if b:
            last=b[-1]
            suf="ɪz" if last in "szʃʒʧʤ" else ("s" if last in "ptkfθ" else "z")
            return b+suf
    if w.endswith("'ve") or w.endswith("'ll") or w.endswith("'d") or w.endswith("'re"):
        stem,tail=w.rsplit("'",1)
        b=get(stem,acc)
        if b: return b+{"ve":"v","ll":"l","d":"d","re":"əɹ" if acc=="us" else "ə"}[tail]
    lem=f2l.get(w)
    if lem and lem!=w:
        b=get(lem,acc)
        if b:
            last=b[-1]
            if w.endswith("ing") and lem and (w[:-3]==lem or w[:-3]+"e"==lem or w[:-4]==lem): return b+"ɪŋ"
            if w.endswith("ed") and (w[:-2]==lem or w[:-1]==lem or w[:-3]==lem or w[:-3]+"y"==lem):
                return b+("ɪd" if last in "td" else ("t" if last in "pkfsʃʧθ" else "d"))
            if w.endswith("s") and (w[:-1]==lem or w[:-2]==lem or w[:-3]+"y"==lem):
                return b+("ɪz" if last in "szʃʒʧʤ" else ("s" if last in "ptkfθ" else "z"))
    return None
for w in sorted(need):
    a=get(w,"us"); b=get(w,"uk")
    if w in out and w not in sw: continue
    if a or b: lex[w]=[a or "",b or ""]
json.dump(lex,open("../app/public/tts/lex.json","w"),ensure_ascii=False,separators=(",",":"))
for i,acc in enumerate(("us","uk")):
    bad=0; miss=collections.Counter()
    for s in slist:
        ts=[t.lower() for t in re.findall(r"[A-Za-z]+(?:'[A-Za-z]+)?",s[0])]
        m=[t for t in ts if not (lex.get(t) and lex[t][i])]
        if m: bad+=1; miss.update(m)
    print(acc,"sentences missing",bad,miss.most_common(15))
print("lex",len(lex))
