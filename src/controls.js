import {icon} from './icons.js'
import {chart} from './trend.js'

export const items={
 Fan:['风扇',-.94,1.074,.058,'fan',3,'角度为左右总范围。切回定向停在当前朝向。'],
 Window:['窗户',-2.38,1.50,-.33,'casement',4,'下窗扇上推后通风。室外较冷时从开口下方进气，较热时从上方进气。'],
 Curtains:['窗帘',-2.155,1.73,.864,'curtain',4,'拉帘后日晒停止，桌面和地板仍有余热。窗帘也会阻挡部分气流。'],
 Radiator:['暖气片',-2.23,.49,-.32,'radiator',4,'暖气片升温后带动空气上升，关掉后也会逐渐散热。'],
 Coffee:['咖啡杯',-.43,.958,-1.08,'cup',2,'咖啡会慢慢冷却。杯口白雾表现冷凝的小液滴，透明水蒸气肉眼不可见。'],
 Lamp:['台灯',.76,1.27,-1.36,'lamp',2,'保持亮度不变，比较不同发热量。关灯后，灯罩与书页会继续散热。'],
 Chair:['座椅',.705,.67,-.36,'seat',1,'只模拟人体散热，不添加人物模型。离座后人体热源移除，椅面会保留余温。'],
 Carpet:['地毯',.391,.04,.354,'carpet',1,'每次最多扬起 250 粒。落回地毯的颗粒还可以被再次扬起。']
}
export const labs=[
 ['阳光里的尘埃','拉帘后，灰尘去了哪里？','冻结同一批样本，记下总数和光束里的粒数。','拉上窗帘','现在看不见光束了。观察悬浮总数，再拉开窗帘复查。','直射光改变颗粒的可见度。这批颗粒仍在原处。','sun'],
 ['一阵风的旅程','风扇能给房间换气吗？','关闭窗户，在风扇前约 70 厘米处设测点。两间房同时观察 5 秒。','打开三档风扇','在相同时间下，比较开启和关闭风扇的测点风速。','风扇加快了局部空气流动。窗户关闭时，房间没有引进室外空气。','wind'],
 ['暖气上方的空气','暖空气会向哪里移动？','将测点放到暖气片上方。比较加热和不加热时的温度与速度。','开启暖气','跟随暖色尾迹，观察上升的空气和周围的补充气流。','空气受热后上升，旁边较冷的空气流入，产生自然对流。','heat'],
 ['熄灯后的余热','关掉台灯，热量会马上消失吗？','在灯罩上方设测点。台灯点亮 5 秒后自动熄灭，再观察 5 秒。对照房间始终关灯。','点亮台灯','比较灯罩上方与对照测点的气温。关灯后留意温度变化。','关灯停止供热。灯罩和书页还会向周围空气散热，温度需要时间回落。','lamp'],
 ['风吹过台灯','风带走的是哪里的热量？','两间书房同时开灯。5 秒后，只在当前房间启动三档风扇吹向台灯。','同时开灯','观察灯罩上方的气温曲线。两盏灯始终保持相同亮度与发热量。','气流把灯罩上方的暖空气吹向一侧。测点气温降低，灯罩仍在发热，电机也在散热。','sweep']
]
export const statusOf=(k,w)=>({
 Fan:['关闭','一档','二档','三档'][w.fan]+(w.fan&&w.sweep?'摇头':''),Window:w.window?w.window+'%':'关闭',
 Curtains:w.curtain?'已拉开':'已合拢',Radiator:w.heat?w.heat+'%':'关闭',
 Coffee:w.cup.toFixed(0)+' °C',Lamp:w.lamp?'已点亮':'已熄灭',Carpet:'可拍打',Chair:w.seated?'人体散热':'空座'
})[k]
export const line=(label,value,unit='')=>'<div class="line"><span>'+label+'</span><b>'+value+'<small>'+unit+'</small></b></div>'
export function head(title,id='editTitle',symbol=''){
 return '<div class="panelHead"><h2 id="'+id+'">'+(symbol?icon(symbol):'')+title+'</h2><button class="close" aria-label="关闭" title="关闭　Esc">'+icon('close')+'</button></div>'
}
export function choice(key,options){
 return '<div class="flex choices">'+options.map(([value,label])=>'<button data-val="'+value+'" data-key="'+key+'">'+label+'</button>').join('')+'</div>'
}
export function range(key,label,min,max,step,unit){
 return '<label class="range"><span class="line">'+label+'<b id="val-'+key+'"></b></span><input aria-label="'+label+'" data-unit="'+unit+'" data-key="'+key+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'"></label>'
}
export function list(){
 const rows=Object.entries(items).map(([k,a])=>'<div class="objectRow"><button data-item="'+k+'">'+icon(a[4])+a[0]+'<small id="state-'+k+'"></small>'+icon('right')+'</button><button data-fast="'+k+'" data-row="'+a[0]+'"><span></span></button></div>').join('')
 return head('物件','editTitle','objects')+'<div class="itemList">'+rows+'</div><div class="flex entries"><button id="sourcesEntry">'+icon('heat')+'热源一览</button><button id="probeEntry">'+icon('pulse')+'空气探针</button></div>'
}
export function device(k){
 const [name,,,,symbol,,tip]=items[k]
 const form={
  Fan:choice('fan',[[0,'关'],[1,'一档'],[2,'二档'],[3,'三档']])+
   '<div class="line swingRead">水平摇头<b id="swingRead"></b></div>'+
   '<div class="swingRail" aria-hidden="true"><i></i><b></b></div>'+
   choice('sweep',[[0,'定向'],[60,'60°'],[90,'90°'],[120,'120°']])+
   '<div id="aims"><button data-aim="front">正前方</button><button data-aim="seat">朝座椅</button><button data-aim="lamp">朝台灯</button></div>'+
   '<details id="fine"><summary><span id="fineLabel">朝向与仰角</span>'+icon('down')+'</summary><div class="rangeGroup">'+range('yaw','水平朝向',-60,60,1,'°')+range('period','往返周期',4,12,1,' s')+
   range('angle','上下仰角',-35,35,5,'°')+'</div></details>',
  Window:range('window','窗户开度',0,100,5,'%')+choice('window',[[0,'关窗'],[50,'半开'],[100,'全开']])+range('outside','室外温度',-5,36,1,' °C'),
  Radiator:range('heat','加热功率',0,100,5,'%')+choice('heat',[[0,'关闭'],[50,'中档'],[100,'全开']]),
  Curtains:choice('curtain',[[0,'拉上窗帘'],[1,'拉开窗帘']]),
  Lamp:choice('lamp',[[0,'关灯'],[1,'开灯']])+range('bulbPower','灯泡发热量',0,100,5,'%'),
  Chair:choice('seated',[[0,'空座'],[1,'模拟有人就坐']]),
  Coffee:range('cup','杯中温度',22,95,1,' °C')+choice('cup',[[22,'换成凉的'],[85,'续杯']]),
  Carpet:'<button id="tap" class="primary">'+icon('dust')+'拍打地毯</button>'
 }[k]
 return head(name,'editTitle',symbol)+form+(k==='Fan'?'':'<p class="why">'+tip+'</p>')+'<div class="readout" id="deviceData"></div><div id="statusLine"></div>'+
 (k==='Carpet'?'<button class="pick" id="chase" hidden>'+icon('target')+'追踪刚扬起的一粒</button>':'')+
 '<div class="panelFoot"><button id="backList">'+icon('back')+'物件</button><button id="deviceHeat">'+icon('heat')+'热量</button><button id="locate">'+icon('focus')+'靠近'+name+'</button></div>'
}
export function styling(){
 return head('粒子与画质','editTitle','tune')+
 
 '<div class="preset"><button data-preset="natural">自然</button><button data-preset="clear">增强</button><button data-preset="quiet">轻盈</button></div>'+
 '<div class="rangeGroup">'+range('brightness','浮尘亮度',20,200,5,'%')+range('density','样本显示比例',10,100,5,'%')+
 range('trail','最长尾迹',.25,1.5,.05,' s')+range('heat','热量浓淡',10,150,5,'%')+'</div>'+
 '<button data-flag="beamOnly" class="switch">只看光束内的灰尘<i></i></button>'+
 '<button data-flag="steam" class="switch">杯口白雾<i></i></button>'+
 '<button id="autoScale" class="switch" title="在完整分辨率下，按屏幕刷新节奏连续显示风扇、窗帘和粒子。关闭后按模拟步播放"><span>流畅播放 · 原画 <small id="scaleValue" aria-hidden="true">100%</small></span><i></i></button>'+
 '<div class="panelFoot"><span id="displayed"></span><button id="lookReset">'+icon('reset')+'恢复默认</button></div>'
}
export function track(){
 return head('追踪尘埃','editTitle','target')+
 '<div id="particleId"></div><div class="readout" id="trackData"></div>'+
 '<div class="flex"><button id="another">'+icon('shuffle')+'换一粒</button><button id="targetParticle">'+icon('focus')+'定位</button></div>'+
 '<button class="pick" id="pick">'+icon('pointer')+'在画面中点选</button><div id="statusLine"></div>'
}
export function lesson(i,phase){
 const l=labs[i]
 return '<div class="eyebrow">实验 0'+(i+1)+'　/　'+['准备','观察','结果'][phase]+'</div>'+head(l[0],'labTitle')+
 '<div class="lessonData" tabindex="0" role="group" aria-label="实验说明与读数"><p>'+l[[2,4,5][phase]]+'</p><div class="readout" id="report"></div>'+
 (i>=3?chart(true):'')+
 '</div><progress aria-label="实验进度" id="progress" max="1" value="0"></progress>'+
 '<button id="action" class="primary">'+(phase===2?'保留结果，继续探索':!phase?l[3]:!i?'重新拉开窗帘':'暂停观察')+'</button>'+
 (phase===2?'<div class="panelFoot"><button id="repeat">'+icon('reset')+'再做一次</button><button id="nextLab">下一实验'+icon('right')+'</button></div>':'')
}
export const help=`
 <h3>如何观察书房</h3><p>拖动旋转，滚轮或双指缩放。点画面上的「摇头」或「关台灯」直接操作。点物件本身或金色标记调整参数。点左上角看读数，点右上角切换视角。点击当前视角可以恢复取景。选中物件后点「靠近」检查细节，再点「返回场景」退回对应机位。点底部时间调整速度或单步，窄屏从「更多 → 播放与速度」进入。面板可点箭头收起，或在标题处上下滑动。</p>
 <div class="keys"><span><kbd>1–5</kbd> 切换视角</span><span><kbd>空格</kbd> 播放与暂停</span><span><kbd>.</kbd> 前进一步</span><span><kbd>F</kbd> 沉浸观察</span><span><kbd>D W T</kbd> 三个图层</span><span><kbd>H</kbd> 隐藏标记</span><span><kbd>P</kbd> 空气探针</span><span><kbd>Esc</kbd> 返回</span><span><kbd>?</kbd> 帮助</span></div>
 <h3>浮尘和轨迹</h3><p>阳光照亮了微粒。「粒子与画质」只影响显示。「流畅播放」在两次模拟之间连续显示运动，关闭后按模拟步刷新。两种方式都保持原画分辨率。暂停、单步和截图显示准确的模拟时刻。「自然」「增强」「轻盈」会一起调节亮度、比例、尾迹和热量，保留光束与白雾开关。「光束内」统计处于直射亮区的悬浮样本，不统计屏幕像素。金色轨迹记录所选样本最近约 1.6 秒的路径。可以先暂停，再点选不同的灰尘回看。轨迹从当前位置回看，每隔 0.25 秒标一个金点。几乎重合的点会合并，屏幕点距还会受视角影响。追踪面板可切换样本、靠近或在场景里直接点选。样本直径 2–26 μm，粒径、散射亮度、扬尘和雾滴为放大示意。</p>
 <h3>气流和热量</h3><p>青色尾迹来自随速度场移动的示踪点，亮端朝前。「最长尾迹」限制可见时长。先暂停，再打开图层，仍能看到刚才的路径。热量以 22 °C 为参考，橙色偏暖，蓝色偏冷。轨迹、温差色块和白雾不会计入灰尘。暂停后可以单步推进。</p>
 <h3>摇头和热交换</h3><p>点「朝向与仰角」或「周期与仰角」微调。风扇可定向送风或在 60°、90°、120° 范围内摇头。未开机时选择摇头或快速朝向会开启二档。改变方向后，近处先感到风，远处会晚一些。周期表示往返一次需要的模拟秒数。青色线是已经流过的轨迹，转头后旧气流仍会向前运动。</p>
 <p>从「物件」打开「热源一览」。灯罩、书页、电机、暖气片、咖啡和日晒表面会与空气换热。选择座椅可以模拟人体散热，仅考虑热效应。室外温度会改变开窗时的进风方向，玻璃关闭时仍会传热。温度变化已加快，数值只用于本场景对照。</p>
 <h3>空气探针</h3><p>从「物件」打开探针，或双击场景放置测点。点选时优先吸附附近的气流或温度尾迹，否则取可见空气区间中点。沿点选时的视线拖动深度滑杆，旋转视角可从侧面查看位置。「随扇头」在送风轴线上随风扇移动，「电机上方」跟随电机，其他测点固定在房间里。曲线记录最近 12 秒的风速或气温。预设点一直记录，自选位置从放置时开始，移动深度会重新记录。向上速度为正，向下为负，尾迹经过这里时的历史速度可能不同。</p>
 <h3>实验范围</h3><p>室内 5 × 4 × 3 米，采用 40 × 24 × 32 网格和 1/24 秒固定步长。剖面为封闭边界，家具使用简化障碍体，开窗进排风为近似。样本数不代表真实粉尘浓度，读数供教学对照。</p>
 <h3>光照与资产</h3><p>静态物件使用烘焙的间接光和遮挡。日光、台灯、织物透光分别混合，局部环境捕捉近似金属反射。图鉴可以旋转和导出独立模型。风扇支持摇头演示，切换视图即可复位，单独导出的风扇也含此段动画。整屋包含第二套 UV 和静态遮挡贴图，网页着色器与模拟程序另行运行。</p>
 <button id="exportRoom" class="primary">${icon('cube')}导出初始书房 · GLB</button>`
