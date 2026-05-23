let treeCanvas, treeCtx;
let treeTransform = { x: 0, y: 0, scale: 1 };
let isDragging = false;
let dragStart = { x: 0, y: 0 };
let treeNodes = [];
let treeEdges = [];
let collapsedNodes = new Set();
let nodeSize = { width: 120, height: 60 };
let levelGap = 100;
let siblingGap = 30;

function initFamilyTree() {
    treeCanvas = document.getElementById('treeCanvas');
    if (!treeCanvas) return;
    
    const container = treeCanvas.parentElement;
    treeCanvas.width = container.clientWidth;
    treeCanvas.height = container.clientHeight;
    treeCtx = treeCanvas.getContext('2d');
    
    calculateTreeLayout();
    drawFamilyTree();
    setupTreeEvents();
    
    document.getElementById('expandAllBtn').onclick = () => {
        collapsedNodes.clear();
        calculateTreeLayout();
        drawFamilyTree();
    };
    
    document.getElementById('collapseAllBtn').onclick = () => {
        treeNodes.forEach(n => {
            if (getChildren(n.id).length > 0) {
                collapsedNodes.add(n.id);
            }
        });
        calculateTreeLayout();
        drawFamilyTree();
    };
    
    document.getElementById('resetViewBtn').onclick = () => {
        treeTransform = { x: 0, y: 0, scale: 1 };
        collapsedNodes.clear();
        calculateTreeLayout();
        drawFamilyTree();
        updateZoomDisplay();
    };
}

function setupTreeEvents() {
    treeCanvas.addEventListener('mousedown', (e) => {
        const rect = treeCanvas.getBoundingClientRect();
        const x = (e.clientX - rect.left - treeTransform.x) / treeTransform.scale;
        const y = (e.clientY - rect.top - treeTransform.y) / treeTransform.scale;
        
        const clickedNode = findNodeAt(x, y);
        if (clickedNode) {
            if (e.detail === 2) {
                toggleCollapse(clickedNode.id);
            }
        } else {
            isDragging = true;
            dragStart = { x: e.clientX - treeTransform.x, y: e.clientY - treeTransform.y };
            treeCanvas.style.cursor = 'grabbing';
        }
    });
    
    treeCanvas.addEventListener('mousemove', (e) => {
        if (isDragging) {
            treeTransform.x = e.clientX - dragStart.x;
            treeTransform.y = e.clientY - dragStart.y;
            drawFamilyTree();
        } else {
            const rect = treeCanvas.getBoundingClientRect();
            const x = (e.clientX - rect.left - treeTransform.x) / treeTransform.scale;
            const y = (e.clientY - rect.top - treeTransform.y) / treeTransform.scale;
            const node = findNodeAt(x, y);
            treeCanvas.style.cursor = node ? 'pointer' : 'grab';
        }
    });
    
    treeCanvas.addEventListener('mouseup', () => {
        isDragging = false;
        treeCanvas.style.cursor = 'grab';
    });
    
    treeCanvas.addEventListener('mouseleave', () => {
        isDragging = false;
        treeCanvas.style.cursor = 'grab';
    });
    
    treeCanvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        const rect = treeCanvas.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;
        
        const delta = e.deltaY > 0 ? 0.9 : 1.1;
        const newScale = Math.max(0.3, Math.min(3, treeTransform.scale * delta));
        
        treeTransform.x = mouseX - (mouseX - treeTransform.x) * (newScale / treeTransform.scale);
        treeTransform.y = mouseY - (mouseY - treeTransform.y) * (newScale / treeTransform.scale);
        treeTransform.scale = newScale;
        
        updateZoomDisplay();
        drawFamilyTree();
    });
    
    treeCanvas.addEventListener('click', (e) => {
        const rect = treeCanvas.getBoundingClientRect();
        const x = (e.clientX - rect.left - treeTransform.x) / treeTransform.scale;
        const y = (e.clientY - rect.top - treeTransform.y) / treeTransform.scale;
        
        const node = findNodeAt(x, y);
        if (node) {
            showNodeInfo(node);
        }
    });
    
    window.addEventListener('resize', () => {
        if (treeCanvas && document.getElementById('tree').classList.contains('active')) {
            const container = treeCanvas.parentElement;
            treeCanvas.width = container.clientWidth;
            treeCanvas.height = container.clientHeight;
            drawFamilyTree();
        }
    });
}

function calculateTreeLayout() {
    treeNodes = [];
    treeEdges = [];
    
    if (appData.members.length === 0) return;
    
    const roots = appData.members.filter(m => getParents(m.id).length === 0);
    const processed = new Set();
    const layout_memo = {};
    let currentX = 50;
    
    function layoutNode(memberId, level, parentX, parentY) {
        if (processed.has(memberId)) {
            if (layout_memo[memberId] !== undefined) {
                return { x: layout_memo[memberId], y: level * levelGap + 50 };
            }
            return null;
        }
        processed.add(memberId);
        
        const member = getMemberById(memberId);
        if (!member) return null;
        
        const children = getChildren(memberId);
        const isCollapsed = collapsedNodes.has(memberId);
        
        let nodeX = currentX;
        let nodeY = level * levelGap + 50;
        
        if (!isCollapsed && children.length > 0) {
            const childPositions = [];
            for (const childId of children) {
                const childPos = layoutNode(childId, level + 1, nodeX, nodeY);
                if (childPos) {
                    childPositions.push(childPos);
                }
            }
            
            if (childPositions.length > 0) {
                const minX = Math.min(...childPositions.map(p => p.x));
                const maxX = Math.max(...childPositions.map(p => p.x));
                nodeX = (minX + maxX) / 2;
            }
        } else {
            currentX += nodeSize.width + siblingGap;
        }
        
        layout_memo[memberId] = nodeX;
        
        const node = {
            id: memberId,
            x: nodeX,
            y: nodeY,
            width: nodeSize.width,
            height: nodeSize.height,
            member: member,
            hasChildren: children.length > 0,
            collapsed: isCollapsed
        };
        
        treeNodes.push(node);
        
        if (parentX !== undefined) {
            treeEdges.push({
                fromX: parentX + nodeSize.width / 2,
                fromY: parentY + nodeSize.height,
                toX: nodeX + nodeSize.width / 2,
                toY: nodeY
            });
        }
        
        const spouses = getSpouse(memberId);
        spouses.forEach(spouseId => {
            if (!processed.has(spouseId)) {
                const spouse = getMemberById(spouseId);
                if (spouse) {
                    const spouseNode = {
                        id: spouseId,
                        x: nodeX + nodeSize.width + 20,
                        y: nodeY,
                        width: nodeSize.width,
                        height: nodeSize.height,
                        member: spouse,
                        hasChildren: false,
                        collapsed: false,
                        isSpouse: true
                    };
                    treeNodes.push(spouseNode);
                    processed.add(spouseId);
                    layout_memo[spouseId] = nodeX + nodeSize.width + 20;
                    
                    treeEdges.push({
                        fromX: nodeX + nodeSize.width,
                        fromY: nodeY + nodeSize.height / 2,
                        toX: nodeX + nodeSize.width + 20,
                        toY: nodeY + nodeSize.height / 2,
                        isSpouse: true
                    });
                }
            }
        });
        
        return { x: nodeX, y: nodeY };
    }
    
    roots.forEach(root => {
        layoutNode(root.id, 0);
        currentX += 100;
    });
    
    if (treeNodes.length > 0) {
        const centerX = (treeCanvas.width / treeTransform.scale) / 2 - nodeSize.width / 2;
        const centerY = 50;
        const minX = Math.min(...treeNodes.map(n => n.x));
        treeTransform.x = centerX - minX;
        treeTransform.y = centerY;
        updateZoomDisplay();
    }
}

function drawFamilyTree() {
    if (!treeCtx) return;
    
    treeCtx.clearRect(0, 0, treeCanvas.width, treeCanvas.height);
    
    treeCtx.save();
    treeCtx.translate(treeTransform.x, treeTransform.y);
    treeCtx.scale(treeTransform.scale, treeTransform.scale);
    
    treeEdges.forEach(edge => {
        treeCtx.beginPath();
        treeCtx.strokeStyle = edge.isSpouse ? '#e84393' : '#999';
        treeCtx.lineWidth = 2;
        
        if (edge.isSpouse) {
            treeCtx.setLineDash([5, 5]);
            treeCtx.moveTo(edge.fromX, edge.fromY);
            treeCtx.lineTo(edge.toX, edge.toY);
        } else {
            treeCtx.setLineDash([]);
            const midY = (edge.fromY + edge.toY) / 2;
            treeCtx.moveTo(edge.fromX, edge.fromY);
            treeCtx.lineTo(edge.fromX, midY);
            treeCtx.lineTo(edge.toX, midY);
            treeCtx.lineTo(edge.toX, edge.toY);
        }
        treeCtx.stroke();
        treeCtx.setLineDash([]);
    });
    
    treeNodes.forEach(node => {
        drawNode(node);
    });
    
    treeCtx.restore();
}

function drawNode(node) {
    const { x, y, width, height, member, hasChildren, collapsed } = node;
    
    const gradient = treeCtx.createLinearGradient(x, y, x, y + height);
    if (member.gender === 'F') {
        gradient.addColorStop(0, '#fce4ec');
        gradient.addColorStop(1, '#f8bbd9');
    } else {
        gradient.addColorStop(0, '#e3f2fd');
        gradient.addColorStop(1, '#bbdefb');
    }
    
    treeCtx.fillStyle = gradient;
    treeCtx.strokeStyle = member.gender === 'F' ? '#e84393' : '#1976d2';
    treeCtx.lineWidth = 2;
    
    roundRect(treeCtx, x, y, width, height, 8);
    treeCtx.fill();
    treeCtx.stroke();
    
    treeCtx.fillStyle = '#333';
    treeCtx.font = 'bold 13px sans-serif';
    treeCtx.textAlign = 'center';
    treeCtx.textBaseline = 'middle';
    treeCtx.fillText(member.name || '未命名', x + width / 2, y + height / 2 - 8);
    
    treeCtx.fillStyle = '#666';
    treeCtx.font = '11px sans-serif';
    const dates = [];
    if (member.birthDate) dates.push(extractYear(member.birthDate));
    if (member.deathDate) dates.push(extractYear(member.deathDate));
    const dateStr = dates.length > 0 ? dates.join(' - ') : '';
    treeCtx.fillText(dateStr, x + width / 2, y + height / 2 + 10);
    
    if (hasChildren) {
        treeCtx.fillStyle = '#667eea';
        treeCtx.beginPath();
        treeCtx.arc(x + width / 2, y + height + 8, 6, 0, Math.PI * 2);
        treeCtx.fill();
        
        treeCtx.fillStyle = 'white';
        treeCtx.font = 'bold 10px sans-serif';
        treeCtx.fillText(collapsed ? '+' : '−', x + width / 2, y + height + 8);
    }
}

function roundRect(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
}

function findNodeAt(x, y) {
    for (const node of treeNodes) {
        if (x >= node.x && x <= node.x + node.width &&
            y >= node.y && y <= node.y + node.height) {
            return node;
        }
    }
    return null;
}

function toggleCollapse(nodeId) {
    if (collapsedNodes.has(nodeId)) {
        collapsedNodes.delete(nodeId);
    } else {
        collapsedNodes.add(nodeId);
    }
    calculateTreeLayout();
    drawFamilyTree();
}

function showNodeInfo(node) {
    const member = node.member;
    const info = [
        `姓名: ${member.name || '未命名'}`,
        `性别: ${member.gender === 'M' ? '男' : member.gender === 'F' ? '女' : '未知'}`,
        member.birthDate ? `出生: ${member.birthDate}` : '',
        member.deathDate ? `逝世: ${member.deathDate}` : '',
        member.birthPlace ? `出生地: ${member.birthPlace}` : '',
        member.occupation ? `职业: ${member.occupation}` : '',
        member.bio ? `简介: ${member.bio}` : ''
    ].filter(Boolean).join('\n');
    
    alert(info);
}

function updateZoomDisplay() {
    document.getElementById('zoomLevel').textContent = Math.round(treeTransform.scale * 100) + '%';
}
