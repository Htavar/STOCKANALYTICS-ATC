// =============================================================================
// COMBINAR FILTROS (DASHBOARD)
// -----------------------------------------------------------------------------
// Com a chave "Combinar Filtros" ligada, cada escolha numa caixa de filtro NÃO
// substitui a anterior: ela é somada e aparece como uma etiqueta (clique no ✖
// para remover).
//   - Entre caixas diferentes (comprador, grupo, classe...) os filtros se somam (E).
//   - Dentro da mesma caixa, os valores escolhidos valem como "um OU outro".
//   - Filtros diversificados (rentabilidade, valor, idade, ISV...) valem todos juntos (E).
// Depende de script.js (state, elements, applyFilters, abrirModalFaixa).
// =============================================================================
(function () {
    'use strict';

    const CAIXAS = [
        { key: 'comprador', id: 'filterComprador', campo: i => i.comprador, rotulo: 'Comprador' },
        { key: 'fornecedor', id: 'filterFornecedor', campo: i => i.fornecedorFormatted, rotulo: 'Fornecedor' },
        { key: 'sta', id: 'filterSta', campo: i => String(i.sta || '').toUpperCase().trim(), rotulo: 'STA', norm: v => String(v).toUpperCase().trim() },
        { key: 'grupo', id: 'filterGrupo', campo: i => i.grupoSubgrupo, rotulo: 'Grupo' },
        { key: 'classe', id: 'filterClasse', campo: i => i.classe, rotulo: 'Classe' }
    ];

    const cmb = {
        on: false,
        sets: { comprador: new Set(), fornecedor: new Set(), sta: new Set(), grupo: new Set(), classe: new Set() },
        divs: []   // [{ modo, params }]
    };

    const $ = (id) => document.getElementById(id);
    const brl = (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    const fmtN = (v) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 });

    function faixaTxt(min, max, fmt, suf) {
        suf = suf || '';
        if (min !== null && max !== null) return `${fmt(min)}${suf} a ${fmt(max)}${suf}`;
        if (min !== null) return `≥ ${fmt(min)}${suf}`;
        return `≤ ${fmt(max)}${suf}`;
    }

    function rotuloDiv(d) {
        const p = d.params || {};
        switch (d.modo) {
            case 'isv': return 'ISV (Idade x Sem Vendas)';
            case 'baixa_autonomia': return 'Baixa Autonomia s/ Pedido';
            case 'baixo_giro': return 'Baixo Giro (idade > 90)';
            case 'valor_idade': return `Idade > ${p.minIdade || 0} d · Valor < ${p.maxValor > 0 ? brl(p.maxValor) : '∞'}`;
            case 'faixa_valor': return `Valor ${faixaTxt(p.valorMin, p.valorMax, brl)}`;
            case 'faixa_idade_valor': {
                const partes = [];
                if (p.idadeMin !== null || p.idadeMax !== null) partes.push(`Idade ${faixaTxt(p.idadeMin, p.idadeMax, fmtN, ' d')}`);
                if (p.valorMin !== null || p.valorMax !== null) partes.push(`Valor ${faixaTxt(p.valorMin, p.valorMax, brl)}`);
                return partes.join(' · ');
            }
            case 'faixa_rent': return `Rent. ${faixaTxt(p.rentMin, p.rentMax, fmtN, '%')}`;
            default: return d.modo;
        }
    }

    function testDiv(item, d) {
        const p = d.params || {};
        switch (d.modo) {
            case 'isv': return item.idade > state.isvParams.minIdade && item.diasSemVenda > state.isvParams.minDiasSemVenda;
            case 'baixa_autonomia': return item.venda30Dias > 0 && item.autonomiaDias < state.baixaAutonomiaParams.maxDias && item.pedidosPendentes === 0;
            case 'baixo_giro': return item.idade > 90;
            case 'valor_idade': {
                const lim = (p.maxValor !== null && p.maxValor !== undefined && p.maxValor > 0) ? p.maxValor : Infinity;
                return item.idade > (p.minIdade || 0) && item.valorEstoqueTotal < lim;
            }
            case 'faixa_valor':
            case 'faixa_idade_valor':
                return (p.idadeMin === null || p.idadeMin === undefined || item.idade >= p.idadeMin) &&
                    (p.idadeMax === null || p.idadeMax === undefined || item.idade <= p.idadeMax) &&
                    (p.valorMin === null || p.valorMin === undefined || item.valorEstoqueTotal >= p.valorMin) &&
                    (p.valorMax === null || p.valorMax === undefined || item.valorEstoqueTotal <= p.valorMax);
            case 'faixa_rent':
                return (p.rentMin === null || p.rentMin === undefined || item.rentabilidade >= p.rentMin) &&
                    (p.rentMax === null || p.rentMax === undefined || item.rentabilidade <= p.rentMax);
            default: return true;
        }
    }

    // Chamado por applyFilters (script.js) para cada item da Dashboard
    function match(item, isSalesTab) {
        if (!cmb.on || isSalesTab) return true;
        for (const c of CAIXAS) {
            const s = cmb.sets[c.key];
            if (s.size && !s.has(c.campo(item))) return false;
        }
        for (const d of cmb.divs) if (!testDiv(item, d)) return false;
        return true;
    }

    function reaplicar() {
        renderChips();
        state.currentPage = 1;
        applyFilters();
    }

    function renderChips() {
        const box = $('combinarChips');
        if (!box) return;
        const chips = [];
        CAIXAS.forEach(c => cmb.sets[c.key].forEach(v =>
            chips.push({ txt: `${c.rotulo}: ${v}`, tipo: 'caixa', key: c.key, val: v })));
        cmb.divs.forEach((d, i) => chips.push({ txt: rotuloDiv(d), tipo: 'div', idx: i }));
        box.classList.toggle('hidden', chips.length === 0);
        box.innerHTML = chips.map((c, n) =>
            `<span class="combinar-chip">${String(c.txt).replace(/&/g, '&amp;').replace(/</g, '&lt;')}<button type="button" data-n="${n}" title="Remover este filtro">✖</button></span>`).join('');
        box._chips = chips;
    }

    function removerChip(n) {
        const box = $('combinarChips');
        const c = box && box._chips && box._chips[n];
        if (!c) return;
        if (c.tipo === 'caixa') {
            cmb.sets[c.key].delete(c.val);
            if (c.key === 'grupo' && typeof updateClasseOptionsDashboard === 'function') updateClasseOptionsDashboard();
        } else {
            cmb.divs.splice(c.idx, 1);
        }
        reaplicar();
    }

    // Soma um filtro diversificado (substitui o de mesmo tipo)
    function addDiv(modo, params) {
        cmb.divs = cmb.divs.filter(d => d.modo !== modo);
        cmb.divs.push({ modo: modo, params: params ? JSON.parse(JSON.stringify(params)) : {} });
        elements.filterDiversificado.value = '';
        reaplicar();
    }

    function limpar() {
        CAIXAS.forEach(c => cmb.sets[c.key].clear());
        cmb.divs = [];
        renderChips();
    }

    function init() {
        const tg = $('toggleCombinar');
        if (!tg) return;

        tg.addEventListener('change', () => {
            cmb.on = tg.checked;
            if (!cmb.on) {
                limpar();
                if (typeof updateClasseOptionsDashboard === 'function') updateClasseOptionsDashboard();
                state.currentPage = 1;
                applyFilters();
            }
        });

        // Caixas de seleção: em modo combinar, a escolha é somada e a caixa volta ao título
        CAIXAS.forEach(c => {
            const sel = $(c.id);
            if (!sel) return;
            sel.addEventListener('change', (e) => {
                if (!cmb.on || !sel.value) return;
                e.stopImmediatePropagation();
                cmb.sets[c.key].add(c.norm ? c.norm(sel.value) : sel.value);
                sel.value = '';
                if (c.key === 'grupo' && typeof updateClasseOptionsDashboard === 'function') updateClasseOptionsDashboard();
                reaplicar();
            }, true);
        });

        // Filtro diversificado
        const div = $('filterDiversificado');
        div.addEventListener('change', (e) => {
            if (!cmb.on || !div.value) return;
            e.stopImmediatePropagation();
            const val = div.value;
            if (val === 'valor_idade') {
                elements.modalFilterConfig.classList.remove('hidden');
            } else if (val === 'faixa_idade_valor' || val === 'faixa_valor' || val === 'faixa_rent') {
                abrirModalFaixa(val);
            } else {
                addDiv(val, null);
            }
        }, true);

        $('combinarChips').addEventListener('click', (e) => {
            const b = e.target.closest('button[data-n]');
            if (b) removerChip(parseInt(b.getAttribute('data-n'), 10));
        });
    }

    window.combinar = { ativo: () => cmb.on, match: match, addDiv: addDiv, limpar: limpar, renderChips: renderChips };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
