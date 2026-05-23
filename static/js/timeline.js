let timelineCanvas, timelineCtx;
let timelineTransform = { x: 0, y: 0, scale: 1 };
let isTimelineDragging = false;
let timelineDragStart = { x: 0, y: 0 };
let timelineItems = [];

function initTimeline() {
    timelineCanvas = document.getElementById('timelineCanvas');
    if (!timelineCanvas) return;
    
    const container = timelineCanvas.parentElement;
    timelineCanvas.width = container.clientWidth;
    timelineCanvas.height = container.clientHeight;
    timelineCtx = timelineCanvas.getContext('2d');
    
    timelineTransform = { x: 0, y: 0, scale: 1 };
    
    calculateTimelineData();
    drawTimeline();
    setupTimelineEvents();
    
    window.addEventListener('resize', () => {
        if (timelineCanvas && document.getElementById('timeline').classList.contains('active')) {
            const container = timelineCanvas.parentElement;
            timelineCanvas.width = container.clientWidth;
            timelineCanvas.height = container.clientHeight;
            drawTimeline();
        }
    });
}

function setupTimelineEvents() {
    timelineCanvas.addEventListener('mousedown', (e) => {
        isTimelineDragging = true;
        timelineDragStart = { x: e.clientX - timelineTransform.x, y: e.clientY - timelineTransform.y };
        timelineCanvas.style.cursor = 'grabbing';
    });
    
    timelineCanvas.addEventListener('mousemove', (e) => {
        if (isTimelineDragging) {
            timelineTransform.x = e.clientX - timelineDragStart.x;
            drawTimeline();
        } else {
            timelineCanvas.style.cursor = 'grab';
        }
    });
    
    timelineCanvas.addEventListener('mouseup', () => {
        isTimelineDragging = false;
        timelineCanvas.style.cursor = 'grab';
    });
    
    timelineCanvas.addEventListener('mouseleave', () => {
        isTimelineDragging = false;
        timelineCanvas.style.cursor = 'grab';
    });
    
    timelineCanvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        const rect = timelineCanvas.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        
        const delta = e.deltaY > 0 ? 0.9 : 1.1;
        const newScale = Math.max(0.3, Math.min(3, timelineTransform.scale * delta));
        
        timelineTransform.x = mouseX - (mouseX - timelineTransform.x) * (newScale / timelineTransform.scale);
        timelineTransform.scale = newScale;
        
        drawTimeline();
    });
    
    timelineCanvas.addEventListener('click', (e) => {
        const rect = timelineCanvas.getBoundingClientRect();
        const x = (e.clientX - rect.left - timelineTransform.x) / timelineTransform.scale;
        const y = (e.clientY - rect.top - timelineTransform.y);
        
        const item = findTimelineItemAt(x, y);
        if (item) {
            showTimelineItemInfo(item);
        }
    });
}

function calculateTimelineData() {
    timelineItems = [];
    
    if (appData.members.length === 0) return;
    
    let minYear = Infinity;
    let maxYear = -Infinity;
    
    appData.members.forEach(member => {
        const birthYear = extractYear(member.birthDate);
        const deathYear = extractYear(member.deathDate);
        
        if (birthYear) {
            minYear = Math.min(minYear, birthYear);
            if (deathYear) {
                maxYear = Math.max(maxYear, deathYear);
            } else {
                maxYear = Math.max(maxYear, birthYear + 1);
            }
        }
    });
    
    if (minYear === Infinity) {
        minYear = 1900;
        maxYear = 2025;
    }
    
    const yearRange = maxYear - minYear;
    const padding = Math.max(10, Math.floor(yearRange * 0.1));
    minYear -= padding;
    maxYear += padding;
    
    let yOffset = 80;
    const rowHeight = 60;
    
    const membersWithDates = appData.members.filter(m => extractYear(m.birthDate));
    
    membersWithDates.forEach((member, index) => {
        const birthYear = extractYear(member.birthDate);
        const deathYear = extractYear(member.deathDate);
        const endYear = deathYear || maxYear;
        
        const row = Math.floor(index / 2);
        const side = index % 2;
        
        timelineItems.push({
            id: member.id,
            member: member,
            birthYear: birthYear,
            deathYear: deathYear,
            startYear: birthYear,
            endYear: endYear,
            y: yOffset + row * rowHeight + side * 25,
            row: row,
            side: side
        });
    });
    
    timelineItems.minYear = minYear;
    timelineItems.maxYear = maxYear;
}

function drawTimeline() {
    if (!timelineCtx) return;
    
    const width = timelineCanvas.width;
    const height = timelineCanvas.height;
    
    timelineCtx.clearRect(0, 0, width, height);
    
    timelineCtx.save();
    timelineCtx.translate(timelineTransform.x, timelineTransform.y);
    timelineCtx.scale(timelineTransform.scale, 1);
    
    const minYear = timelineItems.minYear || 1900;
    const maxYear = timelineItems.maxYear || 2025;
    const yearRange = maxYear - minYear;
    
    const leftMargin = 60;
    const rightMargin = 60;
    const usableWidth = (width / timelineTransform.scale) - leftMargin - rightMargin;
    const pixelsPerYear = usableWidth / yearRange;
    
    const axisY = 40;
    
    timelineCtx.strokeStyle = '#333';
    timelineCtx.lineWidth = 2;
    timelineCtx.beginPath();
    timelineCtx.moveTo(leftMargin, axisY);
    timelineCtx.lineTo(leftMargin + usableWidth, axisY);
    timelineCtx.stroke();
    
    const yearStep = Math.max(1, Math.ceil(50 / (pixelsPerYear * timelineTransform.scale)));
    for (let year = Math.ceil(minYear / yearStep) * yearStep; year <= maxYear; year += yearStep) {
        const x = leftMargin + (year - minYear) * pixelsPerYear;
        
        timelineCtx.strokeStyle = '#ccc';
        timelineCtx.lineWidth = 1;
        timelineCtx.beginPath();
        timelineCtx.moveTo(x, axisY - 5);
        timelineCtx.lineTo(x, axisY + 5);
        timelineCtx.stroke();
        
        timelineCtx.fillStyle = '#666';
        timelineCtx.font = '12px sans-serif';
        timelineCtx.textAlign = 'center';
        timelineCtx.fillText(year.toString(), x, axisY + 20);
        
        timelineCtx.strokeStyle = '#f0f0f0';
        timelineCtx.setLineDash([3, 3]);
        timelineCtx.beginPath();
        timelineCtx.moveTo(x, axisY + 30);
        timelineCtx.lineTo(x, (height / timelineTransform.scale) - 20);
        timelineCtx.stroke();
        timelineCtx.setLineDash([]);
    }
    
    const colorPalette = [
        ['#667eea', '#764ba2'],
        ['#11998e', '#38ef7d'],
        ['#ee0979', '#ff6a00'],
        ['#f7971e', '#ffd200'],
        ['#00c6fb', '#005bea'],
        ['#8e2de2', '#4a00e0'],
        ['#11998e', '#38ef7d'],
        ['#fc466b', '#3f5efb'],
        ['#c471f5', '#fa71cd'],
        ['#4facfe', '#00f2fe']
    ];
    
    timelineItems.forEach((item, index) => {
        const startX = leftMargin + (item.startYear - minYear) * pixelsPerYear;
        const endX = leftMargin + (item.endYear - minYear) * pixelsPerYear;
        const barWidth = Math.max(10, endX - startX);
        const barY = item.y;
        const barHeight = 20;
        
        const colors = colorPalette[index % colorPalette.length];
        
        const gradient = timelineCtx.createLinearGradient(startX, barY, endX, barY + barHeight);
        gradient.addColorStop(0, colors[0]);
        gradient.addColorStop(1, colors[1]);
        
        timelineCtx.fillStyle = gradient;
        timelineCtx.strokeStyle = 'rgba(0,0,0,0.2)';
        timelineCtx.lineWidth = 1;
        
        roundRect(timelineCtx, startX, barY, barWidth, barHeight, 5);
        timelineCtx.fill();
        timelineCtx.stroke();
        
        timelineCtx.beginPath();
        timelineCtx.arc(startX, barY + barHeight / 2, 6, 0, Math.PI * 2);
        timelineCtx.fillStyle = colors[0];
        timelineCtx.fill();
        timelineCtx.strokeStyle = 'white';
        timelineCtx.lineWidth = 2;
        timelineCtx.stroke();
        
        if (item.deathYear) {
            timelineCtx.beginPath();
            timelineCtx.arc(endX, barY + barHeight / 2, 6, 0, Math.PI * 2);
            timelineCtx.fillStyle = colors[1];
            timelineCtx.fill();
            timelineCtx.strokeStyle = 'white';
            timelineCtx.lineWidth = 2;
            timelineCtx.stroke();
            
            timelineCtx.fillStyle = '#999';
            timelineCtx.font = '10px sans-serif';
            timelineCtx.textAlign = 'center';
            timelineCtx.fillText('✝', endX, barY - 5);
        }
        
        timelineCtx.fillStyle = '#333';
        timelineCtx.font = 'bold 11px sans-serif';
        timelineCtx.textAlign = 'left';
        timelineCtx.fillText(item.member.name || '未命名', startX, barY - 8);
        
        timelineCtx.fillStyle = '#666';
        timelineCtx.font = '10px sans-serif';
        const yearText = item.birthYear + (item.deathYear ? ` - ${item.deathYear}` : ' - 至今');
        timelineCtx.fillText(yearText, startX, barY + barHeight + 15);
    });
    
    timelineCtx.fillStyle = '#333';
    timelineCtx.font = 'bold 16px sans-serif';
    timelineCtx.textAlign = 'left';
    timelineCtx.fillText('家族时间轴', leftMargin, 25);
    
    timelineCtx.fillStyle = '#666';
    timelineCtx.font = '12px sans-serif';
    timelineCtx.fillText(`共 ${timelineItems.length} 位成员`, leftMargin + 120, 25);
    
    timelineCtx.restore();
}

function findTimelineItemAt(x, y) {
    for (const item of timelineItems) {
        const minYear = timelineItems.minYear || 1900;
        const maxYear = timelineItems.maxYear || 2025;
        const yearRange = maxYear - minYear;
        
        const leftMargin = 60;
        const rightMargin = 60;
        const usableWidth = (timelineCanvas.width / timelineTransform.scale) - leftMargin - rightMargin;
        const pixelsPerYear = usableWidth / yearRange;
        
        const startX = leftMargin + (item.startYear - minYear) * pixelsPerYear;
        const endX = leftMargin + (item.endYear - minYear) * pixelsPerYear;
        const barY = item.y;
        const barHeight = 20;
        
        if (x >= startX - 10 && x <= endX + 10 &&
            y >= barY - 15 && y <= barY + barHeight + 25) {
            return item;
        }
    }
    return null;
}

function showTimelineItemInfo(item) {
    const member = item.member;
    const info = [
        `姓名: ${member.name || '未命名'}`,
        `性别: ${member.gender === 'M' ? '男' : member.gender === 'F' ? '女' : '未知'}`,
        member.birthDate ? `出生: ${member.birthDate}` : '',
        member.deathDate ? `逝世: ${member.deathDate}` : '',
        member.birthPlace ? `出生地: ${member.birthPlace}` : '',
        member.occupation ? `职业: ${member.occupation}` : ''
    ].filter(Boolean).join('\n');
    
    alert(info);
}
