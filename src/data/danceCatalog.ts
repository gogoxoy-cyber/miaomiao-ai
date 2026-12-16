export type TargetPose =
  | 'shan-bang'
  | 'tuo-zhang'
  | 'shun-feng-qi'
  | 'an-zhang'
  | 'kpop-frame'
  | 'kpop-wave-l'
  | 'kpop-wave-r'
  | 'squat-down'
  | 'squat-up'
  | 'open-chest';

export interface DanceCategory {
  id: string;
  name: string;
  emoji: string;
  color: string;
  bg: string;
  desc: string;
}

export interface DanceVideoItem {
  id: string;
  category: string;
  title: string;
  tag: string;
  level: string;
  bpm: number;
  kcalPerMin: number;
  targetPose: TargetPose;
  desc: string;
  durationSec: number;
  width?: number;
  height?: number;
  hasAudio: boolean;
  videoUrl: string;
  thumbUrl: string;
  isLocalImport?: boolean;
}

export interface DanceCatalogResponse {
  version: number;
  updatedAt: string;
  categories: DanceCategory[];
  videos: DanceVideoItem[];
}

export const DANCE_MEDIA_ORIGIN = 'https://beihetuan.47-86-231-134.sslip.io';
export const DANCE_CATALOG_URL = `${DANCE_MEDIA_ORIGIN}/catalog.json`;

export const DEFAULT_DANCE_CATEGORIES: DanceCategory[] = [
  { id: 'classical', name: '古典舞 · 身韵形体', emoji: '🪷', color: '#F45D7D', bg: '#FFF0F4', desc: '手眼身法、旋转水袖与国风韵律' },
  { id: 'kpop', name: '女团舞 · 甜酷 K-Pop', emoji: '💖', color: '#EC4899', bg: '#FDF2F8', desc: '甜酷卡点、镜面跟跳与副歌连段' },
  { id: 'jazz', name: '爵士舞 · 街舞律动', emoji: '🔥', color: '#F97316', bg: '#FFF7ED', desc: '都市爵士、Hip-Hop 框架与力量控制' },
  { id: 'cardio', name: '燃脂舞 · 居家跳操', emoji: '⚡', color: '#D97706', bg: '#FEFCE8', desc: '高效暴汗燃脂、快乐有氧律动' },
  { id: 'ballet', name: '芭蕾形体 · 气质塑形', emoji: '🦢', color: '#8B5CF6', bg: '#F5F3FF', desc: '天鹅颈直角肩、开肩拔背与核心平衡' },
  { id: 'stretch', name: '练前热身 & 舞后拉伸', emoji: '🌿', color: '#10B981', bg: '#ECFDF5', desc: '关节唤醒、肩颈放松与柔韧拉伸' },
];

const mkItem = (
  id: string,
  category: string,
  title: string,
  tag: string,
  level: string,
  bpm: number,
  kcalPerMin: number,
  targetPose: TargetPose,
  desc: string,
  durationSec = 45
): DanceVideoItem => ({
  id,
  category,
  title,
  tag,
  level,
  bpm,
  kcalPerMin,
  targetPose,
  desc,
  durationSec,
  hasAudio: true,
  videoUrl: `${DANCE_MEDIA_ORIGIN}/videos/${id}.mp4`,
  thumbUrl: `${DANCE_MEDIA_ORIGIN}/thumbs/${id}.jpg`,
});

export const DEFAULT_DANCE_VIDEOS: DanceVideoItem[] = [
  mkItem('classical-gubei', 'classical', '古北国风 · 真人古典舞示范', '国风原声', '零基础', 72, 6.0, 'shan-bang', '真实国风古典舞现场原声示范，体会身韵舒展与眼神流转', 60),
  mkItem('classical-shenyun', 'classical', '古典舞身韵 · 旋转与山膀舒展', '身韵入门', '零基础', 68, 5.8, 'shan-bang', '重点练习沉肩垂肘、立身中轴与优美旋转衔接', 45),
  mkItem('classical-yunshou', 'classical', '古典舞 · 云手与指尖韵律', '手眼身法', '入门', 74, 5.6, 'tuo-zhang', '兰花指与柔和手腕流转练习，打造古典舞灵动手臂线条', 45),
  mkItem('classical-veil', 'classical', '国风轻纱 · 波浪身段与拧倾', '唯美身段', '进阶', 70, 6.2, 'shun-feng-qi', '结合轻纱呼吸感练习上身波浪与拧倾曲线', 45),
  mkItem('classical-flow', 'classical', '古典现当代融合 · 轻盈跳跃', '综合组合', '进阶', 78, 6.8, 'open-chest', '腿部发力与上身飘逸结合，提升舞台表现力与舒展度', 45),

  mkItem('kpop-choreo-5', 'kpop', '五人女团齐舞 · 甜酷街头卡点', '热门齐舞', '零基础', 114, 8.4, 'kpop-frame', '超有氛围感的女团齐舞卡点，跟练节奏感与框架动作', 45),
  mkItem('kpop-neon-solo', 'kpop', '霓虹氛围感 · 女团慢拍 Solo', '氛围甜酷', '入门', 96, 7.2, 'kpop-wave-l', '慢拍控制与性感 Wave 结合，适合新手找女团韵味', 45),
  mkItem('kpop-stage-solo', 'kpop', '炫彩舞台 · 女团高燃副歌连跳', '副歌暴汗', '进阶', 124, 9.4, 'kpop-wave-r', '高燃副歌快节奏连跳，爆发力与甩臂卡点一次练透', 45),
  mkItem('kpop-duo', 'kpop', '双人闺蜜 · 活力卡点女团舞', '快乐跟跳', '零基础', 118, 8.6, 'open-chest', '超解压的双人活力跟跳，零基础也能轻松跟上节拍', 45),
  mkItem('kpop-group-sync', 'kpop', '夜间齐舞 · 女团走位与队形', '齐舞进阶', '进阶', 120, 9.0, 'kpop-frame', '强化节拍精准度与队形律动，练出专业女团既视感', 45),

  mkItem('jazz-bourree', 'jazz', '爵士舞核心步法 · Pas de bourrée 教学', '真人原声教学', '零基础', 102, 7.5, 'kpop-frame', '真实舞蹈老师原声分解爵士舞最经典三步交叉步法', 60),
  mkItem('jazz-urban', 'jazz', '都市爵士 · 气场女舞者律动', '都市 Jazz', '入门', 108, 8.0, 'kpop-wave-l', '练习都市爵士的胸腰隔离与酷飒延伸线条', 45),
  mkItem('jazz-street-crew', 'jazz', '高燃街舞编舞 · 爆发力卡点', '街舞卡点', '进阶', 116, 8.8, 'kpop-wave-r', '强节奏感街舞编舞示范，提升身体控制与重拍质感', 45),
  mkItem('jazz-hiphop-crew', 'jazz', '酷飒 Hip-Hop · 律动框架训练', 'Hip-Hop', '入门', 104, 8.2, 'open-chest', '夯实 Hip-Hop Bounce 上下律动，告别动作僵硬', 45),
  mkItem('jazz-studio-spin', 'jazz', '舞室质感爵士 · 旋转与控制', '舞室跟练', '进阶', 100, 7.8, 'tuo-zhang', '强化留头甩头技巧与旋转稳定性，提升舞感', 45),

  mkItem('cardio-indoor', 'cardio', '居家全身燃脂跳操 · 零基础跟练', '居家燃脂', '零基础', 126, 9.2, 'open-chest', '不占空间的小房间燃脂跳操，快速唤醒全身代谢', 45),
  mkItem('cardio-sweat', 'cardio', '高效暴汗有氧 · 心肺燃脂训练', '暴汗减脂', '入门', 130, 9.8, 'squat-down', '高效心肺燃脂节拍，快速消耗卡路里', 45),
  mkItem('cardio-gym-group', 'cardio', '活力有氧操 · 快乐甩肉连跳', '有氧操', '零基础', 122, 8.8, 'kpop-frame', '经典健身房活力有氧节拍，零门槛轻松跳出好心情', 45),
  mkItem('cardio-sunset', 'cardio', '阳光活力有氧 · 轻盈律动操', '活力减压', '零基础', 118, 8.5, 'open-chest', '轻快不伤膝盖的全身有氧律动，适合晚饭后微汗跟练', 45),
  mkItem('cardio-studio', 'cardio', '全身综合有氧 · 核心塑形跳操', '燃脂塑形', '进阶', 128, 9.6, 'squat-down', '结合深蹲、抬腿与挥臂的综合燃脂训练', 45),

  mkItem('ballet-plie', 'ballet', '芭蕾形体基础教学 · Plié 蹲与拔背', '真人原声教学', '零基础', 66, 5.5, 'squat-down', '真实芭蕾教师原声讲解 Plié 正确膝盖方向与脊柱延展', 60),
  mkItem('ballet-mirror', 'ballet', '镜前芭蕾形体 · 天鹅颈与直角肩', '体态矫正', '零基础', 68, 5.4, 'an-zhang', '改善圆肩驼背与头前倾，每天 5 分钟练出优雅体态', 45),
  mkItem('ballet-grace', 'ballet', '芭蕾优雅手臂组合 · 气质提升', '手臂线条', '入门', 72, 5.8, 'shun-feng-qi', '紧致拜拜肉，练出柔美修长的芭蕾手臂线条', 45),
  mkItem('ballet-pink-spin', 'ballet', '粉樱芭蕾旋转 · 平衡与核心稳度', '核心平衡', '进阶', 76, 6.4, 'tuo-zhang', '强化脚踝力量与核心控制，旋转姿态更从容轻盈', 45),

  mkItem('stretch-neck', 'stretch', '练前肩颈激活 · 告别斜方肌紧绷', '肩颈放松', '零基础', 60, 3.5, 'an-zhang', '练舞前或久坐低头后必练，深度舒缓颈部与斜方肌压力', 45),
  mkItem('stretch-morning', 'stretch', '全身唤醒伸展 · 练前关节热身', '练前热身', '零基础', 64, 4.0, 'open-chest', '全面活动脊柱、肩髋与手腕，预防跳舞拉伤', 45),
  mkItem('stretch-indoor', 'stretch', '舞后居家柔韧拉伸 · 纤细腿部线条', '舞后拉伸', '零基础', 58, 3.6, 'squat-up', '跳完女团舞与燃脂操必做，防止小腿充血变粗', 45),
  mkItem('stretch-legs', 'stretch', '下肢腿部与髋部深度放松', '软开放松', '入门', 60, 4.2, 'squat-down', '放松大腿前后侧与髋关节，助力古典舞软开度提升', 45),
];

export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}
