// --- 1. CONFIG & UTILS ---
const SUPABASE_URL = 'https://xxydrywfcljjcxlfmfky.supabase.co'; // <--- CHANGE THIS
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh4eWRyeXdmY2xqamN4bGZtZmt5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQzNDgwOTQsImV4cCI6MjA4OTkyNDA5NH0.hS7VcTqNG_M59987N0C5qp1GGJSPuy1pE8tb-TKe09s'; // <--- CHANGE THIS


const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
let currentUser = null;

const CryptoUtils = {
    deriveKey: async function(password, salt) { const enc = new TextEncoder(); const keyMaterial = await window.crypto.subtle.importKey("raw", enc.encode(password), { name: "PBKDF2" }, false, ["deriveKey"]); return window.crypto.subtle.deriveKey({ name: "PBKDF2", salt: enc.encode(salt), iterations: 100000, hash: "SHA-256" }, keyMaterial, { name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]); },
    encryptData: async function(plainText, key) { const enc = new TextEncoder(); const iv = window.crypto.getRandomValues(new Uint8Array(12)); const encrypted = await window.crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, enc.encode(plainText)); const combined = new Uint8Array(iv.length + new Uint8Array(encrypted).byteLength); combined.set(iv, 0); combined.set(new Uint8Array(encrypted), iv.length); return btoa(String.fromCharCode(...combined)); },
    decryptData: async function(base64Ciphertext, key) { const combined = new Uint8Array(atob(base64Ciphertext).split("").map(c => c.charCodeAt(0))); const decrypted = await window.crypto.subtle.decrypt({ name: "AES-GCM", iv: combined.slice(0, 12) }, key, combined.slice(12)); return new TextDecoder().decode(decrypted); }
};

const showErr = (msg, err) => { console.error(msg, err); alert(`❌ ${msg}\n${err?.message || ''}`); };

const copyToClipboardFallback = async (text, buttonElement) => {
    try {
        if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(text);
        } else {
            const textArea = document.createElement("textarea");
            textArea.value = text;
            textArea.style.position = "fixed"; textArea.style.left = "-999999px"; textArea.style.top = "-999999px";
            document.body.appendChild(textArea);
            textArea.focus(); textArea.select();
            document.execCommand('copy');
            textArea.remove();
        }
        const icon = buttonElement.querySelector('i'); 
        const originalClass = icon.className;
        icon.className = 'bi bi-check2 text-success fw-bold';
        setTimeout(() => icon.className = originalClass, 2000);
    } catch (err) {
        console.error("Clipboard copy failed:", err);
        alert("Failed to copy automatically. Please copy manually.");
    }
};

document.addEventListener('DOMContentLoaded', async () => {

    // --- 2. AUTHENTICATION ---
    const checkSession = async () => {
        try {
            const { data: { session } } = await supabaseClient.auth.getSession();
            const isAuthPage = window.location.pathname.includes('index.html') || window.location.pathname === '/';
            if (session) { currentUser = session.user; if (isAuthPage) window.location.href = 'dashboard.html'; } 
            else if (!isAuthPage) { window.location.href = 'index.html'; }
        } catch (err) { console.error(err); }
    };
    await checkSession();

    if (document.getElementById('login-btn')) {
        document.getElementById('login-btn').addEventListener('click', async (e) => {
            e.preventDefault(); 
            const email = document.getElementById('email').value, password = document.getElementById('password').value, errDiv = document.getElementById('auth-error');
            if (!email || !password) { errDiv.textContent = "Enter email and password."; errDiv.classList.remove('d-none'); return; }
            const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
            if (error) { errDiv.textContent = error.message; errDiv.classList.remove('d-none'); } else { window.location.href = 'dashboard.html'; }
        });
        document.getElementById('signup-btn').addEventListener('click', async (e) => {
            e.preventDefault();
            const email = document.getElementById('email').value, password = document.getElementById('password').value, errDiv = document.getElementById('auth-error');
            const { error } = await supabaseClient.auth.signUp({ email, password });
            if (error) { errDiv.textContent = error.message; errDiv.classList.remove('d-none'); } else { alert('Signup successful! Log in.'); }
        });
        return; 
    }
    document.getElementById('logout-btn')?.addEventListener('click', async () => { await supabaseClient.auth.signOut(); window.location.href = 'index.html'; });

    // --- 3. UI ROUTING & RESPONSIVENESS ---
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('wrapper-overlay');
    const toggleSidebar = () => { sidebar.classList.toggle('show'); overlay.classList.toggle('show'); };
    
    document.getElementById('toggle-sidebar')?.addEventListener('click', toggleSidebar);
    document.getElementById('close-sidebar-mobile')?.addEventListener('click', toggleSidebar);
    overlay?.addEventListener('click', toggleSidebar);

    document.getElementById('theme-toggle')?.addEventListener('click', () => {
        const html = document.documentElement; const newTheme = html.getAttribute('data-bs-theme') === 'light' ? 'dark' : 'light';
        html.setAttribute('data-bs-theme', newTheme); document.querySelector('#theme-toggle i').className = newTheme === 'light' ? 'bi bi-moon' : 'bi bi-sun';
    });
    
    document.querySelectorAll('#sidebar ul li a').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            document.querySelectorAll('#sidebar ul li').forEach(li => li.classList.remove('active')); link.parentElement.classList.add('active');
            document.querySelectorAll('.module-view').forEach(v => v.classList.add('d-none')); document.getElementById(link.getAttribute('data-target')).classList.remove('d-none');
            document.getElementById('current-module-title').textContent = link.querySelector('span').textContent;
            if (window.innerWidth <= 768) toggleSidebar(); 
        });
    });

    // ==========================================
    // MODULE 1: TO-DO
    // ==========================================
    const todoList = document.getElementById('todo-list');
    if (todoList) {
        let currentCategory = 'Tasks'; const todayStr = new Date().toISOString().split('T')[0];
        document.querySelectorAll('#todo-categories button').forEach(btn => {
            btn.addEventListener('click', (e) => {
                document.querySelectorAll('#todo-categories button').forEach(b => b.classList.remove('active')); e.currentTarget.classList.add('active');
                currentCategory = e.currentTarget.dataset.category; document.getElementById('current-todo-list-title').innerHTML = e.currentTarget.innerHTML; fetchTodos();
            });
        });

        const fetchTodos = async () => {
            todoList.innerHTML = `<tr><td class="text-center py-4"><div class="spinner-border spinner-border-sm text-primary"></div></td></tr>`;
            try {
                let query = supabaseClient.from('todos').select('*').order('created_at', { ascending: false });
                if (currentCategory === 'My Day') query = query.eq('is_my_day', true).eq('my_day_added_at', todayStr);
                else if (currentCategory === 'Important') query = query.eq('is_important', true);
                else if (currentCategory === 'Planned') query = query.not('due_date', 'is', null);
                else query = query.eq('category', 'Tasks');

                const { data, error } = await query; if (error) throw error;
                todoList.innerHTML = '';
                if (!data.length) return todoList.innerHTML = `<tr><td class="text-center text-muted py-5 small">All caught up!</td></tr>`;

                data.forEach(t => {
                    const isDone = t.status === 'Completed'; const starClass = t.is_important ? 'bi-star-fill text-warning' : 'bi-star text-muted';
                    const myDayIcon = (t.is_my_day && t.my_day_added_at === todayStr) ? '<i class="bi bi-sun text-warning ms-2" title="In My Day"></i>' : '';
                    const dateText = t.due_date ? `<div class="small text-danger mt-1"><i class="bi bi-calendar"></i> ${t.due_date}</div>` : '';
                    todoList.insertAdjacentHTML('beforeend', `
                        <tr class="bg-white border-bottom">
                            <td style="width: 40px;" class="text-center"><input class="form-check-input todo-check" type="checkbox" data-id="${t.id}" ${isDone ? 'checked' : ''}></td>
                            <td class="${isDone ? 'text-decoration-line-through text-muted' : 'fw-medium text-dark'}">${t.title} ${myDayIcon} ${dateText}</td>
                            <td style="width: 40px;" class="text-center"><button class="btn btn-sm btn-ghost add-my-day p-1" data-id="${t.id}"><i class="bi bi-sun"></i></button></td>
                            <td style="width: 40px;" class="text-center"><i class="bi ${starClass} fs-5 cursor-pointer toggle-star" data-id="${t.id}" data-val="${t.is_important}"></i></td>
                            <td style="width: 40px;" class="text-center"><i class="bi bi-trash text-danger cursor-pointer delete-todo" data-id="${t.id}"></i></td>
                        </tr>
                    `);
                });
                document.querySelectorAll('.todo-check').forEach(cb => cb.addEventListener('change', async (e) => { await supabaseClient.from('todos').update({ status: e.target.checked ? 'Completed' : 'Pending' }).eq('id', e.target.dataset.id); fetchTodos(); }));
                document.querySelectorAll('.toggle-star').forEach(star => star.addEventListener('click', async (e) => { await supabaseClient.from('todos').update({ is_important: e.target.dataset.val !== 'true' }).eq('id', e.target.dataset.id); fetchTodos(); }));
                document.querySelectorAll('.add-my-day').forEach(btn => btn.addEventListener('click', async (e) => {
                    const id = e.currentTarget.dataset.id; const { data } = await supabaseClient.from('todos').select('is_my_day, my_day_added_at').eq('id', id).single();
                    const isMyDay = data.is_my_day && data.my_day_added_at === todayStr;
                    await supabaseClient.from('todos').update({ is_my_day: !isMyDay, my_day_added_at: todayStr }).eq('id', id); fetchTodos();
                }));
                document.querySelectorAll('.delete-todo').forEach(btn => btn.addEventListener('click', async (e) => { if(confirm("Delete task?")) { await supabaseClient.from('todos').delete().eq('id', e.target.dataset.id); fetchTodos(); } }));
            } catch (err) { showErr("Failed to load tasks", err); }
        };
        document.getElementById('todo-form').addEventListener('submit', async (e) => {
            e.preventDefault(); const titleEl = document.getElementById('new-todo-title'), dateEl = document.getElementById('new-todo-date');
            if(!titleEl.value.trim()) return;
            const btn = document.getElementById('add-todo-btn'); btn.innerHTML = `<span class="spinner-border spinner-border-sm"></span>`; btn.disabled = true;
            try {
                const isMyDay = currentCategory === 'My Day';
                await supabaseClient.from('todos').insert([{ user_id: currentUser.id, title: titleEl.value.trim(), due_date: dateEl.value || null, category: (currentCategory === 'Planned' || currentCategory === 'Important' || isMyDay) ? 'Tasks' : currentCategory, is_important: currentCategory === 'Important', is_my_day: isMyDay, my_day_added_at: isMyDay ? todayStr : null }]);
                titleEl.value = ''; dateEl.value = ''; fetchTodos();
            } catch (err) { showErr("Failed to save task", err); } finally { btn.innerHTML = 'Add'; btn.disabled = false; }
        });
        fetchTodos();
    }

    // ==========================================
    // MODULE 2: NOTES
    // ==========================================
    if (document.getElementById('note-editor')) {
        let currentNoteId = null; const spinner = document.getElementById('note-spinner'), titleInp = document.getElementById('note-title');
        const editBtn = document.getElementById('edit-note-btn'), saveBtn = document.getElementById('save-note-btn'), deleteBtn = document.getElementById('delete-note-btn'), toolbar = document.getElementById('note-toolbar');
        const quillNote = new Quill('#note-editor', { theme: 'snow', readOnly: true, modules: { toolbar: '#note-toolbar' } });

        const setNoteMode = (mode) => { 
            if(mode === 'view') {
                quillNote.disable(); titleInp.readOnly = true; toolbar.classList.add('d-none'); saveBtn.classList.add('d-none');
                if(currentNoteId) { editBtn.classList.remove('d-none'); deleteBtn.classList.remove('d-none'); }
            } else {
                quillNote.enable(); titleInp.readOnly = false; toolbar.classList.remove('d-none'); saveBtn.classList.remove('d-none');
                editBtn.classList.add('d-none'); deleteBtn.classList.add('d-none');
            }
        };

        const fetchNotes = async () => {
            const list = document.getElementById('notes-list'); list.innerHTML = `<div class="text-center py-3"><div class="spinner-border spinner-border-sm text-primary"></div></div>`;
            try {
                const { data, error } = await supabaseClient.from('notes').select('*').order('created_at', { ascending: false }); if (error) throw error;
                list.innerHTML = ''; if(!data.length) return list.innerHTML = `<div class="text-center text-muted small py-3">No notes yet.</div>`;
                data.forEach(n => {
                    const btn = document.createElement('button'); btn.className = 'list-group-item list-group-item-action text-truncate border-0 small py-2'; btn.innerHTML = `<i class="bi bi-file-text text-primary me-2"></i>${n.title || 'Untitled'}`;
                    btn.onclick = () => { currentNoteId = n.id; titleInp.value = n.title; quillNote.root.innerHTML = n.content; setNoteMode('view'); };
                    list.appendChild(btn);
                });
            } catch(err) { showErr("Failed to load notes", err); }
        };

        document.getElementById('new-note-btn').addEventListener('click', () => { currentNoteId = null; titleInp.value = ''; quillNote.root.innerHTML = ''; setNoteMode('edit'); titleInp.focus(); });
        editBtn.addEventListener('click', () => setNoteMode('edit'));
        deleteBtn.addEventListener('click', async () => {
            if(!currentNoteId || !confirm("Delete this note?")) return; spinner.classList.remove('d-none');
            await supabaseClient.from('notes').delete().eq('id', currentNoteId);
            currentNoteId = null; titleInp.value = ''; quillNote.root.innerHTML = ''; setNoteMode('view'); fetchNotes(); spinner.classList.add('d-none');
        });
        saveBtn.addEventListener('click', async () => {
            spinner.classList.remove('d-none');
            try {
                const title = titleInp.value || 'Untitled Note'; const content = quillNote.root.innerHTML;
                if (currentNoteId) { await supabaseClient.from('notes').update({ title, content }).eq('id', currentNoteId); } 
                else { const { data } = await supabaseClient.from('notes').insert([{ user_id: currentUser.id, title, content }]).select(); if(data.length) currentNoteId = data[0].id; }
                setNoteMode('view'); fetchNotes();
            } catch(err) { showErr("Failed to save note", err); } finally { spinner.classList.add('d-none'); }
        });
        fetchNotes();
    }

    // ==========================================
    // MODULE 3: PROJECTS
    // ==========================================
    const projectsTbody = document.getElementById('projects-tbody');
    if (projectsTbody) {
        let taskModalInstance = null, projectModalInstance = null;
        if (typeof bootstrap !== 'undefined') {
            const tModalEl = document.getElementById('taskModal'), pModalEl = document.getElementById('projectModal');
            if(tModalEl) taskModalInstance = new bootstrap.Modal(tModalEl); if(pModalEl) projectModalInstance = new bootstrap.Modal(pModalEl);
        }
        let projectChartInstance = null, currentExportData = [], rawProjects = [], rawTasks = [];

        const fetchProjects = async () => {
            projectsTbody.innerHTML = `<tr><td colspan="4" class="text-center py-5"><div class="spinner-border text-primary"></div></td></tr>`;
            const { data: projects } = await supabaseClient.from('projects').select('*'); const { data: tasks } = await supabaseClient.from('project_tasks').select('*');
            rawProjects = projects || []; rawTasks = tasks || []; renderProjects(rawProjects, rawTasks, false);
        };

        const renderProjects = (projectsToRender, tasksToRender, isSearching) => {
            projectsTbody.innerHTML = ''; currentExportData = []; 
            if (projectsToRender.length === 0) { projectsTbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted py-5">No projects found.</td></tr>'; return; }
            let globalTotalProgress = 0, chartLabels = [], chartData = [];

            projectsToRender.forEach((proj) => {
                const projTasks = tasksToRender.filter(t => t.project_id === proj.id);
                let totalProgress = 0; projTasks.forEach(t => totalProgress += (t.progress === 'Completed' ? 100 : t.progress === 'In Progress' ? 50 : t.progress === 'Pending' ? 10 : 0));
                const overallProgress = projTasks.length > 0 ? Math.round(totalProgress / projTasks.length) : 0;
                globalTotalProgress += overallProgress; chartLabels.push(proj.name); chartData.push(overallProgress);
                currentExportData.push({ "Project / Tasks": proj.name, "Comment": "-", "Progress": overallProgress + "%" });

                const chevronClass = isSearching ? 'bi-chevron-down' : 'bi-chevron-right';
                const rowDisplay = isSearching ? 'table-row' : 'none';
                
                projectsTbody.insertAdjacentHTML('beforeend', `
                    <tr class="${proj.theme_color || 'table-light'} fw-bold align-middle border-bottom project-header-row" data-proj-id="${proj.id}" style="cursor: pointer;">
                        <td class="ps-3"><i class="bi ${chevronClass} me-2 chevron-icon"></i>${proj.name}</td>
                        <td class="text-muted fw-normal" style="font-size: 0.85rem;">${projTasks.length} tasks</td>
                        <td><div class="d-flex align-items-center"><div class="progress flex-grow-1 me-2 shadow-sm bg-white" style="height: 8px;"><div class="progress-bar bg-success" style="width: ${overallProgress}%"></div></div><span style="font-size: 0.85rem;">${overallProgress}%</span></div></td>
                        <td class="text-center"><button class="btn btn-sm btn-light text-primary add-nested-task shadow-sm py-0 px-1 me-1" data-proj-id="${proj.id}"><i class="bi bi-plus-lg"></i></button><button class="btn btn-sm btn-light text-danger delete-proj shadow-sm py-0 px-1" data-proj-id="${proj.id}" data-task-count="${projTasks.length}"><i class="bi bi-trash"></i></button></td>
                    </tr>
                `);

                projTasks.forEach((task) => {
                    const progressVal = (task.progress === 'Completed' ? 100 : task.progress === 'In Progress' ? 50 : task.progress === 'Pending' ? 10 : 0);
                    let badgeColor = task.progress === 'Completed' ? 'bg-success' : task.progress === 'In Progress' ? 'bg-primary' : 'bg-warning text-dark';
                    currentExportData.push({ "Project / Tasks": `    ${task.task_name}`, "Comment": task.comment || "-", "Progress": task.progress });

                    projectsTbody.insertAdjacentHTML('beforeend', `
                        <tr class="bg-white align-middle task-row-${proj.id}" style="font-size: 0.85rem; display: ${rowDisplay};">
                            <td class="text-secondary fw-medium" style="padding-left: 2rem;">${task.task_name} ${task.due_date ? '<span class="badge border text-danger"><i class="bi bi-calendar"></i> '+task.due_date+'</span>' : ''}</td>
                            <td class="text-muted fst-italic">${task.comment || '-'}</td>
                            <td><span class="fw-bold me-2">${progressVal}%</span><span class="badge ${badgeColor}" style="font-size: 0.75em;">${task.progress}</span></td>
                            <td class="text-center"><button class="btn btn-sm btn-ghost edit-task text-secondary py-0 px-1" data-task='${JSON.stringify(task).replace(/'/g, "&#39;")}'><i class="bi bi-pencil"></i></button><button class="btn btn-sm btn-ghost text-danger delete-task py-0 px-1" data-task-id="${task.id}"><i class="bi bi-x-circle"></i></button></td>
                        </tr>
                    `);
                });
            });

            document.getElementById('stat-total-projects').textContent = projectsToRender.length; 
            document.getElementById('stat-avg-progress').textContent = projectsToRender.length > 0 ? `${Math.round(globalTotalProgress / projectsToRender.length)}%` : '0%';
            
            const canvas = document.getElementById('projectProgressChart');
            if(canvas) {
                if (projectChartInstance) projectChartInstance.destroy(); 
                projectChartInstance = new Chart(canvas.getContext('2d'), { type: 'bar', data: { labels: chartLabels, datasets: [{ label: 'Completion %', data: chartData, backgroundColor: 'rgba(74, 144, 226, 0.8)' }] }, options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, max: 100 } }, plugins: { legend: { display: false } } } });
            }
            attachProjectEvents();
        };

        const attachProjectEvents = () => {
            document.querySelectorAll('.project-header-row').forEach(row => {
                row.addEventListener('click', (e) => {
                    if (e.target.closest('button')) return; 
                    const projId = row.dataset.projId; const tasks = document.querySelectorAll(`.task-row-${projId}`); const icon = row.querySelector('.chevron-icon');
                    tasks.forEach(t => t.style.display = t.style.display === 'none' ? 'table-row' : 'none');
                    if(icon) { icon.classList.toggle('bi-chevron-right'); icon.classList.toggle('bi-chevron-down'); }
                });
            });
            document.querySelectorAll('.delete-proj').forEach(btn => btn.addEventListener('click', async (e) => {
                if (parseInt(e.currentTarget.dataset.taskCount) > 0) return alert(`Cannot delete. Project contains tasks.`);
                if(!confirm('Delete empty project?')) return; await supabaseClient.from('projects').delete().eq('id', e.currentTarget.dataset.projId); fetchProjects();
            }));
            document.querySelectorAll('.delete-task').forEach(btn => btn.addEventListener('click', async (e) => {
                if(!confirm('Delete this task?')) return; await supabaseClient.from('project_tasks').delete().eq('id', e.currentTarget.dataset.taskId); fetchProjects();
            }));
            document.querySelectorAll('.add-nested-task').forEach(btn => btn.addEventListener('click', (e) => {
                document.getElementById('task-id').value = ''; document.getElementById('task-project-id').value = e.currentTarget.dataset.projId;
                document.getElementById('task-name').value = ''; document.getElementById('task-comment').value = ''; document.getElementById('task-due-date').value = ''; document.getElementById('task-progress').value = 'ToDo'; 
                if(taskModalInstance) taskModalInstance.show();
            }));
            document.querySelectorAll('.edit-task').forEach(btn => btn.addEventListener('click', (e) => {
                const task = JSON.parse(e.currentTarget.dataset.task);
                document.getElementById('task-id').value = task.id; document.getElementById('task-project-id').value = task.project_id;
                document.getElementById('task-name').value = task.task_name; document.getElementById('task-comment').value = task.comment;
                document.getElementById('task-due-date').value = task.due_date || ''; document.getElementById('task-progress').value = task.progress; 
                if(taskModalInstance) taskModalInstance.show();
            }));
        };

        document.getElementById('save-project-btn')?.addEventListener('click', async () => {
            const name = document.getElementById('new-project-name').value, color = document.getElementById('new-project-color').value;
            if (!name) return; await supabaseClient.from('projects').insert([{ user_id: currentUser.id, name, theme_color: color }]); 
            if(projectModalInstance) projectModalInstance.hide(); fetchProjects();
        });
        
        document.getElementById('save-task-btn')?.addEventListener('click', async () => {
            const id = document.getElementById('task-id').value, project_id = document.getElementById('task-project-id').value;
            const task_name = document.getElementById('task-name').value, comment = document.getElementById('task-comment').value, progress = document.getElementById('task-progress').value, due_date = document.getElementById('task-due-date').value || null;
            if (!task_name) return;
            if (id) await supabaseClient.from('project_tasks').update({ task_name, comment, progress, due_date }).eq('id', id);
            else await supabaseClient.from('project_tasks').insert([{ project_id, user_id: currentUser.id, task_name, comment, progress, due_date }]);
            if(taskModalInstance) taskModalInstance.hide(); fetchProjects();
        });

        document.getElementById('project-search-input')?.addEventListener('input', (e) => {
            const query = e.target.value.toLowerCase(); if (!query) return renderProjects(rawProjects, rawTasks, false);
            const matchedTasks = rawTasks.filter(t => t.task_name.toLowerCase().includes(query) || (t.comment && t.comment.toLowerCase().includes(query)));
            const matchedTaskProjectIds = new Set(matchedTasks.map(t => t.project_id));
            const filteredProjects = rawProjects.filter(p => p.name.toLowerCase().includes(query) || matchedTaskProjectIds.has(p.id));
            const filteredTasks = rawTasks.filter(t => { const parentProject = rawProjects.find(p => p.id === t.project_id); return (parentProject && parentProject.name.toLowerCase().includes(query)) || t.task_name.toLowerCase().includes(query) || (t.comment && t.comment.toLowerCase().includes(query)); });
            renderProjects(filteredProjects, filteredTasks, true);
        });

        document.getElementById('export-excel-btn')?.addEventListener('click', (e) => {
            if (!currentExportData.length) return alert("No data to export!");
            const btn = e.currentTarget; const originalText = btn.innerHTML;
            btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span>'; btn.disabled = true;
            setTimeout(() => { 
                try {
                    let excelData = [ ["PROJECT PORTFOLIO REPORT"], [`Generated: ${new Date().toLocaleDateString()}`], [], ["Project / Task Name", "Comment", "Progress"] ];
                    currentExportData.forEach(row => {
                        const isProject = !row["Project / Tasks"].startsWith("    ");
                        if (isProject) { excelData.push([]); excelData.push([row["Project / Tasks"], row.Comment, row.Progress]); } 
                        else { excelData.push([row["Project / Tasks"].replace("    ", "   ↳ "), row.Comment, row.Progress]); }
                    });
                    const ws = XLSX.utils.aoa_to_sheet(excelData);
                    ws['!cols'] = [{ wch: 45 }, { wch: 35 }, { wch: 15 }]; 
                    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Projects"); XLSX.writeFile(wb, `Project_Matrix_${new Date().toISOString().slice(0,10)}.xlsx`);
                } finally { btn.innerHTML = originalText; btn.disabled = false; }
            }, 50);
        });

        document.getElementById('export-pdf-btn')?.addEventListener('click', (e) => {
            if (currentExportData.length === 0) return alert("No data to export!");
            const btn = e.currentTarget; const originalText = btn.innerHTML;
            btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span>'; btn.disabled = true;
            setTimeout(() => {
                try {
                    const { jsPDF } = window.jspdf; const doc = new jsPDF('p', 'mm', 'a4'); 
                    doc.setFontSize(18); doc.text("Project Portfolio Report", 14, 20); doc.setFontSize(10); doc.setTextColor(100); doc.text(`Generated on: ${new Date().toLocaleDateString()}`, 14, 26);
                    const canvas = document.getElementById('projectProgressChart');
                    if(canvas) { const chartImgUrl = canvas.toDataURL("image/png", 1.0); doc.addImage(chartImgUrl, 'PNG', 14, 32, 180, 50); }
                    const tableRows = currentExportData.map(row => [row["Project / Tasks"], row.Comment, row.Progress]);
                    doc.autoTable({ startY: 90, head: [['Project / Tasks', 'Comment', 'Progress']], body: tableRows, theme: 'grid', headStyles: { fillColor: [74, 144, 226] }, styles: { fontSize: 9 }, didParseCell: function(data) { if (data.row.raw[0] && !data.row.raw[0].startsWith('    ')) { data.cell.styles.fontStyle = 'bold'; data.cell.styles.fillColor = [245, 245, 245]; } } });
                    doc.save(`Project_Report_${new Date().toISOString().slice(0,10)}.pdf`);
                } finally { btn.innerHTML = originalText; btn.disabled = false; }
            }, 50);
        });
        fetchProjects();
    }

    // ==========================================
    // MODULE 4: PASSWORD MANAGER (BITWARDEN THEME)
    // ==========================================
    let aesKey = null;
    let vaultData = { folders: [], items: [], currentFolder: null, currentItem: null };
    let pwdModalInstance = null, folderModalInstance = null;

    if(document.getElementById('passwords-view')) {
        if(typeof bootstrap !== 'undefined') {
            pwdModalInstance = new bootstrap.Modal(document.getElementById('passwordModal'));
            folderModalInstance = new bootstrap.Modal(document.getElementById('folderModal'));
        }
        
        const unlockBtn = document.getElementById('unlock-vault-btn');
        const actionSpinner = document.getElementById('pwd-action-spinner');
        
        document.getElementById('toggle-folder-pane')?.addEventListener('click', () => {
            const leftPane = document.getElementById('pwd-left-pane');
            if (leftPane.classList.contains('d-md-flex')) {
                leftPane.classList.remove('d-md-flex'); leftPane.classList.add('d-md-none');
            } else {
                leftPane.classList.remove('d-md-none'); leftPane.classList.add('d-md-flex');
            }
        });

        unlockBtn?.addEventListener('click', async () => {
            const pwd = document.getElementById('master-password-input').value; if(!pwd) return;
            document.getElementById('vault-unlock-spinner').classList.remove('d-none');
            setTimeout(async () => {
                try {
                    aesKey = await CryptoUtils.deriveKey(pwd, "user-salt-123"); 
                    document.getElementById('master-password-screen').classList.add('d-none'); 
                    document.getElementById('vault-screen').classList.remove('d-none'); 
                    await fetchVaultData();
                } catch(e) { showErr("Invalid Master Password", e); document.getElementById('vault-unlock-spinner').classList.add('d-none'); }
            }, 50);
        });

        const fetchVaultData = async () => {
            actionSpinner.classList.remove('d-none');
            try {
                const fRes = await supabaseClient.from('password_folders').select('*').order('name');
                const iRes = await supabaseClient.from('passwords').select('*').order('updated_at', {ascending: false});
                vaultData.folders = fRes.data || [];
                
                vaultData.items = [];
                for (let item of iRes.data || []) {
                    let dec = "Error"; try { dec = await CryptoUtils.decryptData(item.encrypted_password, aesKey); } catch(e){}
                    vaultData.items.push({...item, decrypted: dec});
                }
                renderFolders(); renderPwdList();
            } catch(e) { showErr("Failed to load vault", e); }
            finally { actionSpinner.classList.add('d-none'); }
        };

        const renderFolders = () => {
            const folderList = document.getElementById('folder-list');
            folderList.innerHTML = `<li class="nav-item"><a class="nav-link ${!vaultData.currentFolder ? 'active' : ''}" data-id=""><i class="bi bi-shield-check me-2"></i> All Items</a></li>`;
            
            vaultData.folders.forEach(f => {
                const isActive = vaultData.currentFolder === f.id;
                folderList.insertAdjacentHTML('beforeend', `
                    <li class="nav-item d-flex justify-content-between align-items-center">
                        <a class="nav-link flex-grow-1 text-truncate-safe ${isActive ? 'active' : ''}" data-id="${f.id}"><i class="bi bi-folder${isActive ? '-fill' : ''} me-2"></i> ${f.name}</a>
                        <i class="bi bi-trash text-white opacity-50 delete-folder cursor-pointer px-2 flex-shrink-0" data-id="${f.id}" title="Delete Folder"></i>
                    </li>
                `);
            });

            const folderSelect = document.getElementById('pwd-folder');
            folderSelect.innerHTML = '<option value="">No Folder</option>';
            vaultData.folders.forEach(f => { folderSelect.insertAdjacentHTML('beforeend', `<option value="${f.id}">${f.name}</option>`); });

            document.querySelectorAll('#folder-list .nav-link').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    vaultData.currentFolder = e.currentTarget.dataset.id || null;
                    renderFolders(); renderPwdList();
                });
            });

            document.querySelectorAll('.delete-folder').forEach(btn => {
                btn.addEventListener('click', async (e) => {
                    if(!confirm("Delete folder? Items inside will be moved to 'All Items'.")) return;
                    actionSpinner.classList.remove('d-none');
                    await supabaseClient.from('password_folders').delete().eq('id', e.currentTarget.dataset.id);
                    if(vaultData.currentFolder === e.currentTarget.dataset.id) vaultData.currentFolder = null;
                    await fetchVaultData();
                });
            });
        };

        const renderPwdList = (searchQuery = '') => {
            const tbody = document.getElementById('password-list'); tbody.innerHTML = '';
            
            let filteredItems = vaultData.currentFolder ? vaultData.items.filter(i => i.folder_id === vaultData.currentFolder) : vaultData.items;
            if(searchQuery) filteredItems = filteredItems.filter(i => i.service_name.toLowerCase().includes(searchQuery) || i.username.toLowerCase().includes(searchQuery));
            
            if(!filteredItems.length) { tbody.innerHTML = '<div class="text-center py-5 text-muted small">No items found.</div>'; return; }

            filteredItems.forEach(p => {
                const domain = p.website ? (p.website.replace(/^(?:https?:\/\/)?(?:www\.)?/i, "").split('/')[0]) : null;
                const iconHtml = domain ? `<img src="https://www.google.com/s2/favicons?domain=${domain}&sz=64" style="width:36px; height:36px; border-radius:6px;" class="shadow-sm flex-shrink-0">` : `<div class="bg-primary text-white d-flex justify-content-center align-items-center rounded shadow-sm flex-shrink-0" style="width:36px; height:36px;"><i class="bi bi-shield-lock"></i></div>`;
                
                tbody.insertAdjacentHTML('beforeend', `
                    <div class="pwd-item-btn ${vaultData.currentItem === p.id ? 'active' : ''}" data-id="${p.id}">
                        ${iconHtml}
                        <div class="ms-3 text-truncate-safe text-start flex-grow-1">
                            <div class="fw-bold text-dark text-truncate-safe" style="font-size:0.95rem;">${p.service_name}</div>
                            <div class="text-muted small text-truncate-safe">${p.username}</div>
                        </div>
                        <div class="d-flex gap-1 flex-shrink-0 pwd-quick-actions ms-2 align-items-center">
                            <button class="btn btn-sm btn-light border text-secondary quick-copy-btn px-2 py-1 shadow-sm" data-val="${p.username}" title="Copy Username"><i class="bi bi-person"></i></button>
                            <button class="btn btn-sm btn-light border text-secondary quick-copy-btn px-2 py-1 shadow-sm" data-val="${p.decrypted}" title="Copy Password"><i class="bi bi-key"></i></button>
                            <i class="bi bi-chevron-right text-muted opacity-50 ms-1 d-md-none"></i>
                        </div>
                    </div>
                `);
            });

            document.querySelectorAll('.pwd-item-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    if (e.target.closest('.quick-copy-btn')) return; 
                    vaultData.currentItem = e.currentTarget.dataset.id;
                    renderPwdList(searchQuery); 
                    renderPwdDetails(vaultData.items.find(i => i.id === vaultData.currentItem));
                });
            });

            document.querySelectorAll('.quick-copy-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    copyToClipboardFallback(e.currentTarget.dataset.val, e.currentTarget);
                });
            });
        };

        const renderPwdDetails = (item) => {
            document.getElementById('pwd-details-empty').classList.add('d-none');
            document.getElementById('pwd-details-content').classList.remove('d-none');
            document.getElementById('pwd-details-content').classList.add('d-flex');

            document.getElementById('det-title').textContent = item.service_name;

            const folderName = vaultData.folders.find(f => f.id === item.folder_id)?.name || 'No folder';
            const domain = item.website ? (item.website.replace(/^(?:https?:\/\/)?(?:www\.)?/i, "").split('/')[0]) : null;
            const iconHtml = domain ? `<img src="https://www.google.com/s2/favicons?domain=${domain}&sz=128" style="width:54px; height:54px; border-radius:10px;" class="shadow-sm border flex-shrink-0">` : `<div class="bg-primary text-white d-flex justify-content-center align-items-center rounded shadow-sm flex-shrink-0" style="width:54px; height:54px; font-size:24px;"><i class="bi bi-shield-lock"></i></div>`;

            document.getElementById('det-body').innerHTML = `
                <div class="d-flex align-items-center mb-4" style="min-width: 0;">
                    ${iconHtml}
                    <div class="ms-3 text-truncate-safe">
                        <h4 class="m-0 fw-bold text-dark text-truncate-safe">${item.service_name}</h4>
                        <div class="text-muted small mt-1 text-truncate-safe"><i class="bi bi-folder-fill text-warning me-1"></i>${folderName}</div>
                    </div>
                </div>

                <div class="pwd-detail-card">
                    <div class="pwd-detail-card-header">Login Credentials</div>
                    <div class="pwd-detail-card-body">
                        <div class="mb-3">
                            <label class="small text-muted mb-1">Username</label>
                            <div class="d-flex justify-content-between align-items-center pwd-field-bg gap-2">
                                <span class="fs-6 text-dark font-monospace text-truncate-safe">${item.username}</span>
                                <button class="btn btn-sm btn-light border text-secondary copy-btn flex-shrink-0 px-2 py-1 shadow-sm" data-val="${item.username}" title="Copy Username"><i class="bi bi-clipboard"></i></button>
                            </div>
                        </div>
                        <div>
                            <label class="small text-muted mb-1">Password</label>
                            <div class="d-flex justify-content-between align-items-center pwd-field-bg gap-2">
                                <input type="password" class="form-control-plaintext fs-6 text-dark font-monospace p-0 text-truncate-safe" value="${item.decrypted}" id="detail-pwd-display" readonly>
                                <div class="d-flex gap-1 flex-shrink-0">
                                    <button class="btn btn-sm btn-light border text-secondary py-1 px-2 shadow-sm" onclick="const x=document.getElementById('detail-pwd-display'); x.type=x.type==='password'?'text':'password'" title="Toggle Visibility"><i class="bi bi-eye"></i></button>
                                    <button class="btn btn-sm btn-light border text-secondary copy-btn py-1 px-2 shadow-sm" data-val="${item.decrypted}" title="Copy Password"><i class="bi bi-clipboard"></i></button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="pwd-detail-card">
                    <div class="pwd-detail-card-header">Autofill Options</div>
                    <div class="pwd-detail-card-body">
                        <label class="small text-muted mb-1">Website</label>
                        <div class="d-flex justify-content-between align-items-center pwd-field-bg gap-2">
                            ${item.website ? `<a href="${item.website}" target="_blank" class="text-decoration-none text-primary text-truncate-safe">${item.website}</a>` : '<span class="text-muted fst-italic text-truncate-safe">None configured</span>'}
                            ${item.website ? `<button class="btn btn-sm btn-light border text-secondary copy-btn flex-shrink-0 px-2 py-1 shadow-sm" data-val="${item.website}" title="Copy URL"><i class="bi bi-clipboard"></i></button>` : ''}
                        </div>
                    </div>
                </div>

                <div class="pwd-detail-card">
                    <div class="pwd-detail-card-header">Item History</div>
                    <div class="pwd-detail-card-body text-muted small">
                        <div class="mb-1 text-truncate-safe"><i class="bi bi-clock-history me-1"></i> Last edited: ${new Date(item.updated_at || item.created_at).toLocaleString()}</div>
                        <div class="text-truncate-safe"><i class="bi bi-calendar-plus me-1"></i> Created: ${new Date(item.created_at).toLocaleString()}</div>
                    </div>
                </div>
            `;

            // Attach Custom Clipboard Logic
            document.querySelectorAll('#det-body .copy-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.preventDefault(); e.stopPropagation();
                    copyToClipboardFallback(e.currentTarget.dataset.val, e.currentTarget);
                });
            });

            document.getElementById('detail-delete-btn').addEventListener('click', async (e) => {
                if(!confirm("Delete this credential permanently?")) return;
                actionSpinner.classList.remove('d-none');
                await supabaseClient.from('passwords').delete().eq('id', item.id);
                vaultData.currentItem = null; document.getElementById('pwd-details-content').classList.add('d-none'); document.getElementById('pwd-details-empty').classList.remove('d-none');
                await fetchVaultData();
            });

            document.getElementById('detail-edit-btn').addEventListener('click', () => {
                document.getElementById('pwd-id').value = item.id; document.getElementById('pwd-service').value = item.service_name;
                document.getElementById('pwd-website').value = item.website || ''; document.getElementById('pwd-folder').value = item.folder_id || '';
                document.getElementById('pwd-username').value = item.username; document.getElementById('pwd-password').value = item.decrypted;
                document.getElementById('passwordModalTitle').textContent = 'Edit Credential';
                if(pwdModalInstance) pwdModalInstance.show();
            });

            if(window.innerWidth <= 768) {
                document.getElementById('pwd-middle-pane').classList.add('d-none');
                document.getElementById('pwd-right-pane').classList.remove('d-none');
            }
        };

        // Actions
        document.getElementById('pwd-search-input').addEventListener('input', (e) => renderPwdList(e.target.value.toLowerCase()));
        
        document.getElementById('pwd-back-btn').addEventListener('click', () => {
            document.getElementById('pwd-right-pane').classList.add('d-none'); document.getElementById('pwd-middle-pane').classList.remove('d-none');
            vaultData.currentItem = null; renderPwdList();
        });

        document.getElementById('new-pwd-btn').addEventListener('click', () => {
            document.getElementById('pwd-id').value = ''; document.getElementById('pwd-service').value = '';
            document.getElementById('pwd-website').value = ''; document.getElementById('pwd-folder').value = vaultData.currentFolder || '';
            document.getElementById('pwd-username').value = ''; document.getElementById('pwd-password').value = '';
            document.getElementById('passwordModalTitle').textContent = 'Add Credential';
            if(pwdModalInstance) pwdModalInstance.show();
        });

        document.getElementById('pwd-toggle-vis').addEventListener('click', () => { const inp = document.getElementById('pwd-password'); inp.type = inp.type === 'password' ? 'text' : 'password'; });
        document.getElementById('pwd-gen-btn').addEventListener('click', () => {
            const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()_+"; let pass = ""; 
            for(let i=0;i<16;i++) pass += chars.charAt(Math.floor(Math.random() * chars.length));
            document.getElementById('pwd-password').value = pass; document.getElementById('pwd-password').type = 'text'; 
        });

        document.getElementById('save-folder-btn').addEventListener('click', async () => {
            const name = document.getElementById('new-folder-name').value.trim(); if(!name) return alert("Folder name required.");
            actionSpinner.classList.remove('d-none');
            try { 
                await supabaseClient.from('password_folders').insert([{ user_id: currentUser.id, name }]);
                document.getElementById('new-folder-name').value = ''; if(folderModalInstance) folderModalInstance.hide(); await fetchVaultData();
            } catch(e) { showErr("Failed to create folder", e); actionSpinner.classList.add('d-none'); }
        });

        document.getElementById('save-pwd-btn').addEventListener('click', async () => {
            const id = document.getElementById('pwd-id').value, service_name = document.getElementById('pwd-service').value.trim();
            const website = document.getElementById('pwd-website').value.trim(), folder_id = document.getElementById('pwd-folder').value || null;
            const username = document.getElementById('pwd-username').value.trim(), rawPwd = document.getElementById('pwd-password').value;

            if(!service_name || !username || !rawPwd) return alert("Service, Username, and Password are required.");
            actionSpinner.classList.remove('d-none');
            try {
                const encrypted_password = await CryptoUtils.encryptData(rawPwd, aesKey);
                const payload = { user_id: currentUser.id, service_name, website, folder_id, username, encrypted_password, updated_at: new Date().toISOString() };
                if (id) await supabaseClient.from('passwords').update(payload).eq('id', id); else await supabaseClient.from('passwords').insert([payload]);
                if(pwdModalInstance) pwdModalInstance.hide(); await fetchVaultData();
                if(id && vaultData.currentItem === id) renderPwdDetails(vaultData.items.find(i => i.id === id)); // refresh detail view
            } catch(e) { showErr("Failed to save", e); actionSpinner.classList.add('d-none'); }
        });
    }

    // ==========================================
    // MODULE 5: PDF UNLOCKER (IFRAME)
    // ==========================================
    // No JS required for the iframe

    // ==========================================
    // MODULE 6: FLASHCARDS 
    // ==========================================
    const decksList = document.getElementById('decks-list');
    if (decksList) {
        let currentDeckId = null, fcCards = [], fcIndex = 0; const fcSpinner = document.getElementById('fc-spinner'); const todayStr = new Date().toISOString().split('T')[0];
        window.gradeCard = async (grade) => {
            if(!fcCards.length) return; const card = fcCards[fcIndex]; let ease = card.ease || 2.5; let interval = card.interval || 0;
            if (grade === 'hard') { interval = 1; ease = Math.max(1.3, ease - 0.2); } else if (grade === 'good') { interval = (interval === 0) ? 1 : interval * 2; } else if (grade === 'easy') { interval = (interval === 0) ? 4 : Math.round(interval * ease); ease += 0.15; }
            const nextReview = new Date(); nextReview.setDate(nextReview.getDate() + interval);
            fcSpinner.classList.remove('d-none'); await supabaseClient.from('flashcards').update({ interval, ease, next_review: nextReview.toISOString().split('T')[0] }).eq('id', card.id);
            fcCards.splice(fcIndex, 1); if(fcIndex >= fcCards.length) fcIndex = 0; fcSpinner.classList.add('d-none'); showCard();
        };
        const fetchDecks = async () => {
            decksList.innerHTML = `<div class="text-center py-3"><div class="spinner-border spinner-border-sm text-primary"></div></div>`;
            const { data } = await supabaseClient.from('flashcard_decks').select('*'); decksList.innerHTML = '';
            data?.forEach(d => {
                const btn = document.createElement('button'); btn.className = 'list-group-item list-group-item-action border-0 small fw-medium text-secondary'; btn.innerHTML = `<i class="bi bi-folder2 text-warning me-2"></i>${d.title}`;
                btn.onclick = async () => {
                    currentDeckId = d.id; document.getElementById('active-deck-title').innerHTML = `<i class="bi bi-collection"></i> ${d.title}`; document.getElementById('study-area').classList.remove('d-none'); document.getElementById('delete-deck-btn').classList.remove('d-none');
                    fcSpinner.classList.remove('d-none'); const res = await supabaseClient.from('flashcards').select('*').eq('deck_id', d.id).lte('next_review', todayStr); fcSpinner.classList.add('d-none');
                    fcCards = res.data || []; fcIndex = 0; showCard();
                };
                decksList.appendChild(btn);
            });
        };
        const showCard = () => {
            document.getElementById('flashcard-container').classList.remove('flipped');
            if(!fcCards.length) { document.getElementById('fc-front').textContent = "All caught up!"; document.getElementById('fc-back').textContent = "No cards due today."; document.getElementById('sm2-buttons').classList.add('d-none'); } 
            else { document.getElementById('fc-front').textContent = fcCards[fcIndex].question; document.getElementById('fc-back').textContent = fcCards[fcIndex].answer; document.getElementById('sm2-buttons').classList.remove('d-none'); }
        };
        document.getElementById('new-deck-btn').addEventListener('click', async () => { const t = prompt("Deck Title:"); if(t) { await supabaseClient.from('flashcard_decks').insert([{ user_id: currentUser.id, title: t.trim() }]); fetchDecks(); } });
        document.getElementById('delete-deck-btn').addEventListener('click', async () => { if(!confirm("Delete deck?")) return; await supabaseClient.from('flashcard_decks').delete().eq('id', currentDeckId); document.getElementById('study-area').classList.add('d-none'); document.getElementById('delete-deck-btn').classList.add('d-none'); fetchDecks(); });
        document.getElementById('delete-card-btn').addEventListener('click', async (e) => { e.stopPropagation(); if(!confirm("Delete card?")) return; await supabaseClient.from('flashcards').delete().eq('id', fcCards[fcIndex].id); fcCards.splice(fcIndex, 1); if(fcIndex >= fcCards.length) fcIndex = 0; showCard(); });
        document.getElementById('flashcard-container').addEventListener('click', function() { this.classList.toggle('flipped'); });
        document.getElementById('add-fc-form').addEventListener('submit', async (e) => {
            e.preventDefault(); const q = document.getElementById('new-fc-q').value, a = document.getElementById('new-fc-a').value; if(!q || !a || !currentDeckId) return;
            const btn = document.getElementById('add-fc-btn'); btn.disabled = true;
            await supabaseClient.from('flashcards').insert([{ deck_id: currentDeckId, question: q.trim(), answer: a.trim() }]); document.getElementById('new-fc-q').value=''; document.getElementById('new-fc-a').value=''; 
            const res = await supabaseClient.from('flashcards').select('*').eq('deck_id', currentDeckId).lte('next_review', todayStr); fcCards = res.data || []; fcIndex = fcCards.length-1; showCard(); btn.disabled = false;
        });
        fetchDecks();
    }

    // ==========================================
    // MODULE 7: KNOWLEDGE BASE
    // ==========================================
    if (document.getElementById('kb-editor')) {
        let currentKbId = null; const spinner = document.getElementById('kb-spinner'), titleInp = document.getElementById('kb-title'), catInp = document.getElementById('kb-category'), lastUpdatedText = document.getElementById('kb-last-updated');
        const editBtn = document.getElementById('edit-kb-btn'), saveBtn = document.getElementById('save-kb-btn'), exportBtn = document.getElementById('export-kb-btn'), deleteBtn = document.getElementById('delete-kb-btn'), toolbar = document.getElementById('kb-toolbar');

        let quillModules = {
            toolbar: {
                container: '#kb-toolbar',
                handlers: {
                    'table-insert': function() {
                        const rows = prompt("Rows:","3")||3, cols = prompt("Cols:","3")||3;
                        let html = '<table style="width: 100%; border-collapse: collapse; margin-bottom: 1rem;"><tbody>';
                        for (let r = 0; r < rows; r++) { html += '<tr>'; for (let c = 0; c < cols; c++) { html += r === 0 ? '<th style="border: 1px solid #dee2e6; padding: 0.75rem; background-color: #f8f9fa;">Header</th>' : '<td style="border: 1px solid #dee2e6; padding: 0.75rem;">Data</td>'; } html += '</tr>'; }
                        html += '</tbody></table><p><br></p>'; this.quill.clipboard.dangerouslyPasteHTML(this.quill.getSelection(true).index, html);
                    },
                    'shape-insert': function() { this.quill.clipboard.dangerouslyPasteHTML(this.quill.getSelection(true).index, '<hr style="border: 2px solid #4A90E2; margin: 20px 0;"><p><br></p>'); }
                }
            }
        };

        try { if (typeof ImageResize !== 'undefined') { Quill.register('modules/imageResize', ImageResize); quillModules.imageResize = { displaySize: true }; } } catch(e){}
        const quillKB = new Quill('#kb-editor', { theme: 'snow', readOnly: true, modules: quillModules });

        document.querySelector('.ql-table-insert')?.addEventListener('click', function() { quillKB.getModule('toolbar').handlers['table-insert'].call({quill: quillKB}); });
        document.querySelector('.ql-shape-insert')?.addEventListener('click', function() { quillKB.getModule('toolbar').handlers['shape-insert'].call({quill: quillKB}); });

        quillKB.root.addEventListener('paste', async (e) => {
            if(titleInp.readOnly) return; let items = (e.clipboardData || window.clipboardData).items;
            for (let i = 0; i < items.length; i++) {
                if (items[i].type.indexOf('image') !== -1) {
                    e.preventDefault(); spinner.classList.remove('d-none');
                    try {
                        let file = items[i].getAsFile(); const fileName = `kb_${Date.now()}.${file.name.split('.').pop() || 'png'}`;
                        await supabaseClient.storage.from('screenshots').upload(fileName, file);
                        const { data: { publicUrl } } = supabaseClient.storage.from('screenshots').getPublicUrl(fileName);
                        quillKB.insertEmbed(quillKB.getSelection(true).index, 'image', publicUrl);
                    } catch(err) { showErr("Failed to upload image", err); } finally { spinner.classList.add('d-none'); }
                }
            }
        });

        const setKbMode = (mode) => { 
            if(mode === 'view') {
                quillKB.disable(); titleInp.readOnly = true; catInp.readOnly = true; toolbar.classList.add('d-none'); saveBtn.classList.add('d-none');
                if(currentKbId) { editBtn.classList.remove('d-none'); exportBtn.classList.remove('d-none'); deleteBtn.classList.remove('d-none'); }
            } else {
                quillKB.enable(); titleInp.readOnly = false; catInp.readOnly = false; toolbar.classList.remove('d-none'); saveBtn.classList.remove('d-none');
                editBtn.classList.add('d-none'); exportBtn.classList.add('d-none'); deleteBtn.classList.add('d-none'); lastUpdatedText.textContent = "Editing..."; 
            }
        };

        const fetchKB = async (q = '') => {
            const list = document.getElementById('kb-list'); list.innerHTML = `<div class="text-center py-3"><div class="spinner-border spinner-border-sm text-primary"></div></div>`;
            try {
                let query = supabaseClient.from('knowledge_base').select('*').order('updated_at', { ascending: false }); if(q) query = query.ilike('title', `%${q}%`);
                const { data, error } = await query; if(error) throw error;
                list.innerHTML = ''; if(!data.length) return list.innerHTML = `<div class="text-center text-muted small py-3">No articles found.</div>`;
                data.forEach(d => {
                    const btn = document.createElement('button'); btn.className = 'list-group-item list-group-item-action border-0 px-2 py-2 mb-1 rounded bg-light'; btn.innerHTML = `<div class="fw-bold small text-truncate text-primary">${d.title}</div><div class="text-muted" style="font-size:0.75rem;"><i class="bi bi-tag"></i> ${d.category}</div>`;
                    btn.onclick = () => { currentKbId = d.id; titleInp.value = d.title; catInp.value = d.category; quillKB.root.innerHTML = d.content; lastUpdatedText.innerHTML = `<i class="bi bi-clock-history"></i> Updated: ${new Date(d.updated_at || d.created_at).toLocaleString()}`; setKbMode('view'); };
                    list.appendChild(btn);
                });
            } catch(err) { showErr("Failed to load KB", err); }
        };

        document.getElementById('new-kb-btn').addEventListener('click', () => { currentKbId = null; titleInp.value = ''; catInp.value = ''; quillKB.root.innerHTML = ''; lastUpdatedText.textContent = ''; setKbMode('edit'); titleInp.focus(); });
        editBtn.addEventListener('click', () => setKbMode('edit'));
        deleteBtn.addEventListener('click', async () => { if(!currentKbId || !confirm("Delete this article?")) return; spinner.classList.remove('d-none'); await supabaseClient.from('knowledge_base').delete().eq('id', currentKbId); currentKbId = null; titleInp.value = ''; catInp.value = ''; quillKB.root.innerHTML = ''; lastUpdatedText.textContent = ''; setKbMode('view'); fetchKB(); spinner.classList.add('d-none'); });
        
        exportBtn.addEventListener('click', (e) => {
            const btn = e.currentTarget; const originalText = btn.innerHTML;
            btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span>'; btn.disabled = true;
            setTimeout(() => { // Yield to show spinner
                try {
                    const element = document.createElement('div'); element.innerHTML = `<h2>${titleInp.value}</h2><p style="color:gray; font-size: 12px;">${lastUpdatedText.textContent}</p><hr/>${quillKB.root.innerHTML}`; 
                    html2pdf().set({ margin: 10, filename: `${titleInp.value}.pdf`, html2canvas: { scale: 2 }, jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' } }).from(element).save();
                } finally { btn.innerHTML = originalText; btn.disabled = false; }
            }, 50);
        });
        
        saveBtn.addEventListener('click', async () => {
            const title = titleInp.value.trim(); if(!title) return alert("Article title required!"); spinner.classList.remove('d-none');
            try {
                const category = catInp.value.trim() || 'General', content = quillKB.root.innerHTML, nowStr = new Date().toISOString(); 
                if (currentKbId) await supabaseClient.from('knowledge_base').update({ title, category, content, updated_at: nowStr }).eq('id', currentKbId);
                else { const { data } = await supabaseClient.from('knowledge_base').insert([{ user_id: currentUser.id, title, category, content, updated_at: nowStr }]).select(); if(data.length) currentKbId = data[0].id; }
                setKbMode('view'); fetchKB();
            } catch(err) { showErr("Failed to publish", err); } finally { spinner.classList.add('d-none'); }
        });
        document.getElementById('kb-search').addEventListener('input', e => fetchKB(e.target.value)); fetchKB();
    }
});