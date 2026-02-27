/**
 * 帧数据预处理脚本
 * 将 1772 个 txt 文件合并为单个 frames.json
 */
const fs = require('fs');
const path = require('path');

const TOTAL_FRAMES = 1772;
const TEXT_DIR = path.join(__dirname, '..', 'text');
const OUTPUT_DIR = path.join(__dirname, 'public', 'frames');

// 确保输出目录存在
fs.mkdirSync(OUTPUT_DIR, { recursive: true });

const frames = [];

console.log('开始合并帧数据...');

for (let i = 1; i <= TOTAL_FRAMES; i++) {
  const filename = `txt (${i}).txt`;
  const filepath = path.join(TEXT_DIR, filename);
  
  try {
    const content = fs.readFileSync(filepath, 'utf-8');
    frames.push(content);
  } catch (err) {
    console.error(`读取第 ${i} 帧失败: ${err.message}`);
    frames.push('');
  }
  
  // 每 100 帧打印一次进度
  if (i % 100 === 0) {
    console.log(`进度: ${i}/${TOTAL_FRAMES} (${Math.round(i/TOTAL_FRAMES*100)}%)`);
  }
}

const outputPath = path.join(OUTPUT_DIR, 'frames.json');
fs.writeFileSync(outputPath, JSON.stringify(frames));

const stats = fs.statSync(outputPath);
console.log(`\n完成! 已生成 frames.json`);
console.log(`文件大小: ${(stats.size / 1024 / 1024).toFixed(2)} MB`);
console.log(`总帧数: ${frames.length}`);
