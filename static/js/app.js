let appData = { members: [], relations: [] };
let editingMemberId = null;

document.addEventListener('DOMContentLoaded', () => {
    initTabs();
    initModals();
    loadData();
});

function initTabs() {
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const tab = btn.dataset.tab;
            document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
            btn.classList.add('active');
            document.getElementById(tab).classList.add('active');
            if (tab === 'tree') {
                setTimeout(() => initFamilyTree(), 100);
            } else if (tab === 'timeline') {
                setTimeout(() => initTimeline(), 100);
            } else if (tab === 'stats') {
                updateStats();
            } else if (tab === 'lca') {
                updateLcaSelects();
            } else if (tab === 'relations') {
                updateInferredRelations();
            }
        });
    });
}

function initModals() {
    document.getElementById('addMemberBtn').addEventListener('click', () => openMemberModal());
    document.getElementById('addRelationBtn').addEventListener('click', () => openRelationModal());
    document.querySelectorAll('.close').forEach(close => {
        close.addEventListener('click', () => {
            close.closest('.modal').style.display = 'none';
        });
    });
    window.addEventListener('click', (e) => {
        if (e.target.classList.contains('modal')) {
            e.target.style.display = 'none';
        }
    });
    document.getElementById('memberForm').addEventListener('submit', handleMemberSubmit);
    document.getElementById('relationForm').addEventListener('submit', handleRelationSubmit);
    document.getElementById('importBtn').addEventListener('click', handleImport);
    document.getElementById('exportBtn').addEventListener('click', handleExport);
    document.getElementById('findLcaBtn').addEventListener('click', findLCA);
}

async function loadData() {
    try {
        const res = await fetch('/api/data');
        appData = await res.json();
        renderMemberList();
        renderRelationList();
        updateRelationSelects();
        updateLcaSelects();
        updateStats();
        updateInferredRelations();
    } catch (err) {
        console.error('加载数据失败:', err);
    }
}

function renderMemberList() {
    const container = document.getElementById('memberList');
    if (appData.members.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">👨‍👩‍👧‍👦</div>
                <p>暂无成员，点击"添加成员"开始创建家谱</p>
            </div>
        `;
        return;
    }
    container.innerHTML = appData.members.map(m => `
        <div class="member-card ${m.gender === 'F' ? 'female' : ''}">
            <div class="member-card-header">
                <span class="member-name">${escapeHtml(m.name || '未命名')}</span>
                <span class="member-gender ${m.gender === 'F' ? 'female' : ''}">
                    ${m.gender === 'M' ? '男' : m.gender === 'F' ? '女' : '未知'}
                </span>
            </div>
            <div class="member-info">
                ${m.birthDate ? `<div>🎂 ${escapeHtml(m.birthDate)}</div>` : ''}
                ${m.deathDate ? `<div>🕊️ ${escapeHtml(m.deathDate)}</div>` : ''}
                ${m.birthPlace ? `<div>📍 ${escapeHtml(m.birthPlace)}</div>` : ''}
                ${m.occupation ? `<div>💼 ${escapeHtml(m.occupation)}</div>` : ''}
            </div>
            <div class="member-actions">
                <button class="btn-edit" onclick="editMember('${m.id}')">编辑</button>
                <button class="btn-delete" onclick="deleteMember('${m.id}')">删除</button>
            </div>
        </div>
    `).join('');
}

function renderRelationList() {
    const container = document.getElementById('relationList');
    if (appData.relations.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">🔗</div>
                <p>暂无关系，点击"添加关系"开始建立成员联系</p>
            </div>
        `;
        return;
    }
    const typeNames = {
        father: '父子',
        mother: '母子',
        spouse: '配偶',
        sibling: '兄弟姐妹'
    };
    container.innerHTML = appData.relations.map(r => {
        const fromName = getMemberName(r.from);
        const toName = getMemberName(r.to);
        let text = '';
        if (r.type === 'father') {
            text = `${fromName} 是 ${toName} 的父亲`;
        } else if (r.type === 'mother') {
            text = `${fromName} 是 ${toName} 的母亲`;
        } else if (r.type === 'spouse') {
            text = `${fromName} 与 ${toName} 是配偶`;
        } else if (r.type === 'sibling') {
            text = `${fromName} 与 ${toName} 是兄弟姐妹`;
        }
        return `
            <div class="relation-item">
                <span class="relation-text">${text}</span>
                <button class="btn-delete" onclick="deleteRelation('${r.id}')">删除</button>
            </div>
        `;
    }).join('');
}

function getMemberName(id) {
    const m = appData.members.find(x => x.id === id);
    return m ? escapeHtml(m.name || '未命名') : '未知';
}

function getMemberById(id) {
    return appData.members.find(x => x.id === id);
}

function openMemberModal(member = null) {
    editingMemberId = member ? member.id : null;
    document.getElementById('modalTitle').textContent = member ? '编辑成员' : '添加成员';
    document.getElementById('memberId').value = member ? member.id : '';
    document.getElementById('memberName').value = member ? member.name || '' : '';
    document.getElementById('memberGender').value = member ? member.gender || '' : '';
    document.getElementById('memberBirthDate').value = member ? member.birthDate || '' : '';
    document.getElementById('memberDeathDate').value = member ? member.deathDate || '' : '';
    document.getElementById('memberBirthPlace').value = member ? member.birthPlace || '' : '';
    document.getElementById('memberOccupation').value = member ? member.occupation || '' : '';
    document.getElementById('memberPhoto').value = member ? member.photo || '' : '';
    document.getElementById('memberBio').value = member ? member.bio || '' : '';
    document.getElementById('memberModal').style.display = 'block';
}

function openRelationModal() {
    updateRelationSelects();
    document.getElementById('relationModal').style.display = 'block';
}

function updateRelationSelects() {
    const options = appData.members.map(m => 
        `<option value="${m.id}">${escapeHtml(m.name || '未命名')}</option>`
    ).join('');
    document.getElementById('relationFrom').innerHTML = options;
    document.getElementById('relationTo').innerHTML = options;
}

function updateLcaSelects() {
    const options = appData.members.map(m => 
        `<option value="${m.id}">${escapeHtml(m.name || '未命名')}</option>`
    ).join('');
    document.getElementById('lcaMember1').innerHTML = options;
    document.getElementById('lcaMember2').innerHTML = options;
}

async function handleMemberSubmit(e) {
    e.preventDefault();
    const member = {
        name: document.getElementById('memberName').value,
        gender: document.getElementById('memberGender').value,
        birthDate: document.getElementById('memberBirthDate').value,
        deathDate: document.getElementById('memberDeathDate').value,
        birthPlace: document.getElementById('memberBirthPlace').value,
        occupation: document.getElementById('memberOccupation').value,
        photo: document.getElementById('memberPhoto').value,
        bio: document.getElementById('memberBio').value
    };
    try {
        if (editingMemberId) {
            member.id = editingMemberId;
            await fetch(`/api/member/${editingMemberId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(member)
            });
        } else {
            await fetch('/api/member', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(member)
            });
        }
        document.getElementById('memberModal').style.display = 'none';
        loadData();
    } catch (err) {
        console.error('保存成员失败:', err);
    }
}

async function handleRelationSubmit(e) {
    e.preventDefault();
    const relation = {
        from: document.getElementById('relationFrom').value,
        to: document.getElementById('relationTo').value,
        type: document.getElementById('relationType').value
    };
    if (relation.from === relation.to) {
        alert('不能选择同一个成员！');
        return;
    }
    try {
        await fetch('/api/relation', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(relation)
        });
        document.getElementById('relationModal').style.display = 'none';
        loadData();
    } catch (err) {
        console.error('保存关系失败:', err);
    }
}

function editMember(id) {
    const member = getMemberById(id);
    if (member) openMemberModal(member);
}

async function deleteMember(id) {
    if (!confirm('确定要删除这个成员吗？相关的关系也会被删除。')) return;
    try {
        await fetch(`/api/member/${id}`, { method: 'DELETE' });
        loadData();
    } catch (err) {
        console.error('删除成员失败:', err);
    }
}

async function deleteRelation(id) {
    if (!confirm('确定要删除这个关系吗？')) return;
    try {
        await fetch(`/api/relation/${id}`, { method: 'DELETE' });
        loadData();
    } catch (err) {
        console.error('删除关系失败:', err);
    }
}

async function handleImport() {
    const fileInput = document.getElementById('gedcomFile');
    const file = fileInput.files[0];
    if (!file) {
        alert('请选择要导入的GEDCOM文件！');
        return;
    }
    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const res = await fetch('/api/import', {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain' },
                body: e.target.result
            });
            const result = await res.json();
            const importResult = document.getElementById('importResult');
            importResult.textContent = `导入成功！新增 ${result.members} 个成员，${result.relations} 个关系。`;
            importResult.className = 'success';
            loadData();
        } catch (err) {
            const importResult = document.getElementById('importResult');
            importResult.textContent = '导入失败：' + err.message;
            importResult.className = 'error';
        }
    };
    reader.readAsText(file);
}

function handleExport() {
    window.location.href = '/api/export';
}

function getParents(memberId) {
    const parents = [];
    appData.relations.forEach(r => {
        if ((r.type === 'father' || r.type === 'mother') && r.to === memberId) {
            parents.push(r.from);
        }
    });
    return parents;
}

function getChildren(memberId) {
    const children = [];
    appData.relations.forEach(r => {
        if ((r.type === 'father' || r.type === 'mother') && r.from === memberId) {
            children.push(r.to);
        }
    });
    return children;
}

function getSpouse(memberId) {
    const spouses = [];
    appData.relations.forEach(r => {
        if (r.type === 'spouse') {
            if (r.from === memberId) spouses.push(r.to);
            if (r.to === memberId) spouses.push(r.from);
        }
    });
    return [...new Set(spouses)];
}

function getSiblings(memberId) {
    const siblings = new Set();
    appData.relations.forEach(r => {
        if (r.type === 'sibling') {
            if (r.from === memberId) siblings.add(r.to);
            if (r.to === memberId) siblings.add(r.from);
        }
    });
    const parents = getParents(memberId);
    parents.forEach(p => {
        getChildren(p).forEach(c => {
            if (c !== memberId) siblings.add(c);
        });
    });
    return [...siblings];
}

function updateInferredRelations() {
    const container = document.getElementById('inferredList');
    const inferred = [];
    
    appData.members.forEach(m1 => {
        appData.members.forEach(m2 => {
            if (m1.id >= m2.id) return;
            const relation = inferRelation(m1.id, m2.id);
            if (relation) {
                inferred.push({
                    from: m1.name,
                    to: m2.name,
                    relation: relation
                });
            }
        });
    });
    
    if (inferred.length === 0) {
        container.innerHTML = '<div style="color: #888; font-size: 0.9rem;">暂无推断的间接关系</div>';
        return;
    }
    
    container.innerHTML = inferred.map(item => `
        <div class="inferred-item">${escapeHtml(item.from)} 是 ${escapeHtml(item.to)} 的 ${item.relation}</div>
    `).join('');
}

function inferRelation(id1, id2) {
    if (hasDirectRelation(id1, id2)) return null;
    
    const ancestors1 = getAncestors(id1);
    const ancestors2 = getAncestors(id2);
    
    for (const a1 of ancestors1) {
        for (const a2 of ancestors2) {
            if (a1.id === a2.id) {
                if (a1.depth === 1 && a2.depth === 1) return '兄弟姐妹';
                if (a1.depth === 1 && a2.depth === 2) return '叔伯/姑姑';
                if (a1.depth === 2 && a2.depth === 1) return '侄子/侄女';
                if (a1.depth === 2 && a2.depth === 2) return '堂兄弟姐妹';
                if (a1.depth === 1 && a2.depth > 2) return `祖辈（${a2.depth - 1}代）`;
                if (a1.depth > 2 && a2.depth === 1) return `孙辈（${a1.depth - 1}代）`;
                if (a1.depth === 2 && a2.depth > 2) return `祖辈（${a2.depth}代）`;
                if (a1.depth > 2 && a2.depth === 2) return `孙辈（${a1.depth}代）`;
            }
        }
    }
    
    const depth1 = getDepthToAncestor(id1, id2);
    if (depth1 > 0) {
        if (depth1 === 1) return '子女';
        if (depth1 === 2) return '孙子女';
        if (depth1 === 3) return '曾孙子女';
        return `${depth1}代孙`;
    }
    
    const depth2 = getDepthToAncestor(id2, id1);
    if (depth2 > 0) {
        if (depth2 === 1) return '父母';
        if (depth2 === 2) return '祖父母';
        if (depth2 === 3) return '曾祖父母';
        return `${depth2}代祖`;
    }
    
    return null;
}

function hasDirectRelation(id1, id2) {
    return appData.relations.some(r => 
        (r.from === id1 && r.to === id2) || (r.from === id2 && r.to === id1)
    );
}

function getAncestors(memberId, depth = 1, visited = new Set()) {
    if (visited.has(memberId)) return [];
    visited.add(memberId);
    
    const ancestors = [];
    const parents = getParents(memberId);
    parents.forEach(p => {
        ancestors.push({ id: p, depth: depth });
        ancestors.push(...getAncestors(p, depth + 1, visited));
    });
    return ancestors;
}

function getDepthToAncestor(startId, targetId, visited = new Set()) {
    if (startId === targetId) return 0;
    if (visited.has(startId)) return -1;
    visited.add(startId);
    
    const parents = getParents(startId);
    for (const p of parents) {
        const depth = getDepthToAncestor(p, targetId, visited);
        if (depth >= 0) return depth + 1;
    }
    return -1;
}

function findLCA() {
    const id1 = document.getElementById('lcaMember1').value;
    const id2 = document.getElementById('lcaMember2').value;
    const resultDiv = document.getElementById('lcaResult');
    
    if (!id1 || !id2) {
        resultDiv.innerHTML = '请选择两个成员！';
        resultDiv.className = 'lca-result error';
        return;
    }
    
    if (id1 === id2) {
        resultDiv.innerHTML = '请选择两个不同的成员！';
        resultDiv.className = 'lca-result error';
        return;
    }
    
    const lca = findLCAAlgorithm(id1, id2);
    const member1 = getMemberById(id1);
    const member2 = getMemberById(id2);
    
    if (!lca || lca.ancestor === null) {
        resultDiv.innerHTML = `
            <strong>${escapeHtml(member1.name)}</strong> 和 
            <strong>${escapeHtml(member2.name)}</strong> 
            ${lca ? lca.message : '没有找到公共祖先。'}
        `;
        resultDiv.className = 'lca-result error';
        return;
    }
    
    const lcaMember = getMemberById(lca.ancestor);
    resultDiv.innerHTML = `
        <strong>${escapeHtml(member1.name)}</strong> 和 
        <strong>${escapeHtml(member2.name)}</strong> 的最近公共祖先是：<br>
        <h3 style="margin-top: 0.5rem;">👤 ${escapeHtml(lcaMember.name || '未命名')}</h3>
        ${member1.name} 是 ${lcaMember.name} 的 ${describeGeneration(lca.depth1)}<br>
        ${member2.name} 是 ${lcaMember.name} 的 ${describeGeneration(lca.depth2)}
    `;
    resultDiv.className = 'lca-result';
}

function findLCAAlgorithm(id1, id2) {
    const ancestors_a = new Map();
    const queue_a = [[id1, 0]];
    const visited_a = new Set();
    
    while (queue_a.length > 0) {
        const [current, depth] = queue_a.shift();
        if (visited_a.has(current)) continue;
        visited_a.add(current);
        ancestors_a.set(current, depth);
        
        const parents = getParents(current);
        parents.forEach(p => queue_a.push([p, depth + 1]));
    }
    
    const ancestors_b = new Map();
    const queue_b = [[id2, 0]];
    const visited_b = new Set();
    
    while (queue_b.length > 0) {
        const [current, depth] = queue_b.shift();
        if (visited_b.has(current)) continue;
        visited_b.add(current);
        ancestors_b.set(current, depth);
        
        const parents = getParents(current);
        parents.forEach(p => queue_b.push([p, depth + 1]));
    }
    
    const set_a = new Set(ancestors_a.keys());
    const set_b = new Set(ancestors_b.keys());
    const ancestors_intersection = new Set([...set_a].filter(x => set_b.has(x)));
    
    if (ancestors_intersection.size === 0) {
        return { ancestor: null, message: '两人无公共祖先' };
    }
    
    let min_depth_sum = Infinity;
    let lca_id = null;
    let depth1 = 0;
    let depth2 = 0;
    
    for (const ancestor_id of ancestors_intersection) {
        const d1 = ancestors_a.get(ancestor_id);
        const d2 = ancestors_b.get(ancestor_id);
        const depth_sum = d1 + d2;
        if (depth_sum < min_depth_sum) {
            min_depth_sum = depth_sum;
            lca_id = ancestor_id;
            depth1 = d1;
            depth2 = d2;
        }
    }
    
    return {
        ancestor: lca_id,
        depth1: depth1,
        depth2: depth2
    };
}

function describeGeneration(depth) {
    if (depth === 0) return '本人';
    if (depth === 1) return '子女';
    if (depth === 2) return '孙子女';
    if (depth === 3) return '曾孙子女';
    if (depth === 4) return '玄孙子女';
    return `${depth}代孙`;
}

function updateStats() {
    const total = appData.members.length;
    document.getElementById('totalMembers').textContent = total;
    
    let totalLifespan = 0;
    let lifespanCount = 0;
    
    appData.members.forEach(m => {
        const birthYear = extractYear(m.birthDate);
        const deathYear = extractYear(m.deathDate);
        if (birthYear && deathYear) {
            totalLifespan += (deathYear - birthYear);
            lifespanCount++;
        }
    });
    
    const avgLifespan = lifespanCount > 0 ? (totalLifespan / lifespanCount).toFixed(1) : 'N/A';
    document.getElementById('avgLifespan').textContent = avgLifespan + (lifespanCount > 0 ? ' 岁' : '');
    
    const longestLineage = findLongestLineage();
    document.getElementById('longestLineage').textContent = longestLineage + ' 代';
    
    updateRegionDistribution();
}

function extractYear(dateStr) {
    if (!dateStr) return null;
    const match = dateStr.match(/(\d{4})/);
    return match ? parseInt(match[1]) : null;
}

function findLongestLineage() {
    let maxDepth = 0;
    
    function dfs(memberId, depth, visited) {
        if (visited.has(memberId)) return;
        visited.add(memberId);
        if (depth > maxDepth) maxDepth = depth;
        
        const children = getChildren(memberId);
        children.forEach(c => dfs(c, depth + 1, new Set(visited)));
    }
    
    const roots = appData.members.filter(m => getParents(m.id).length === 0);
    roots.forEach(r => dfs(r.id, 1, new Set()));
    
    return maxDepth;
}

function updateRegionDistribution() {
    const regions = {};
    appData.members.forEach(m => {
        const place = m.birthPlace || '未知';
        regions[place] = (regions[place] || 0) + 1;
    });
    
    const sortedRegions = Object.entries(regions).sort((a, b) => b[1] - a[1]);
    const total = appData.members.length;
    
    const container = document.getElementById('regionList');
    if (sortedRegions.length === 0) {
        container.innerHTML = '<div style="color: #888;">暂无地区数据</div>';
        return;
    }
    
    container.innerHTML = sortedRegions.map(([region, count]) => {
        const percent = total > 0 ? ((count / total) * 100).toFixed(1) : 0;
        return `
            <div class="region-item">
                <span>${escapeHtml(region)}</span>
                <div class="region-bar">
                    <div class="region-bar-fill" style="width: ${percent}%"></div>
                </div>
                <span>${count}人 (${percent}%)</span>
            </div>
        `;
    }).join('');
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}
