const WHATSAPP_NUMERO = "5561984185218";
const PEDIDO_MINIMO_ENTREGA = 40;
const LIMITE_FRETE_GRATIS = 65;
const SENHA_PADRAO_LOJA = "hamorym123";
const STORAGE_KEY_LOJA = "hamorym_loja_config_v2";

const NOMES_PRODUTOS = {
    "barras-tradicionais": { singular: "barra", plural: "barras", titulo: "Barras recheadas tradicionais" },
    "barras-especiais": { singular: "barra", plural: "barras", titulo: "Barras recheadas especiais" },
    "alfajores": { singular: "alfajor", plural: "alfajores", titulo: "Alfajores" },
    "donuts-frutas": { singular: "donut", plural: "donuts", titulo: "Donuts de chocolate e frutas" },
    "donuts-especiais": { singular: "donut", plural: "donuts", titulo: "Donuts especiais" },
    "barra-carinho": { singular: "barra", plural: "barras", titulo: "Barra com Carinho" }
};

const ESTADO_PADRAO = {
    senha: SENHA_PADRAO_LOJA,
    indisponiveis: [],
    novidade: {
        ativa: false,
        dataEspecial: "",
        titulo: "",
        descricao: "",
        imagem: ""
    }
};

let estadoLoja = carregarEstadoLoja();
let carrinho = [];
let indiceFrase = 0;
let fotoNovidadeTemporaria = "";

function carregarEstadoLoja() {
    try {
        const bruto = localStorage.getItem(STORAGE_KEY_LOJA);
        if (!bruto) return structuredClone(ESTADO_PADRAO);
        const parsed = JSON.parse(bruto);
        return {
            senha: parsed.senha || SENHA_PADRAO_LOJA,
            indisponiveis: Array.isArray(parsed.indisponiveis) ? parsed.indisponiveis : [],
            novidade: {
                ...ESTADO_PADRAO.novidade,
                ...(parsed.novidade || {})
            }
        };
    } catch (_) {
        return structuredClone(ESTADO_PADRAO);
    }
}

function salvarEstadoLoja() {
    try {
        localStorage.setItem(STORAGE_KEY_LOJA, JSON.stringify(estadoLoja));
    } catch (_) {
        // Ignora erro caso imagem grande exceda limite do localStorage
    }
}

function formatarMoeda(valor) {
    return valor.toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    });
}

function obterTamanhoCaixa(valorFormato) {
    if (!valorFormato || !valorFormato.startsWith("caixa-")) return null;
    const numero = Number(valorFormato.replace("caixa-", ""));
    return Number.isFinite(numero) && numero > 0 ? numero : null;
}

function distribuirInicial(sabores, total) {
    const qtdSabores = sabores.length;
    const base = Math.floor(total / qtdSabores);
    let resto = total % qtdSabores;

    return sabores.map((sabor) => {
        const extra = resto > 0 ? 1 : 0;
        if (resto > 0) resto -= 1;
        return { sabor, qtd: base + extra };
    });
}

function ajustarDistribuicao(distribuicao, indiceAlterado, novaQtd, totalCaixa) {
    const qtdClamped = Math.max(0, Math.min(totalCaixa, novaQtd));
    distribuicao[indiceAlterado].qtd = qtdClamped;

    let soma = distribuicao.reduce((acc, item) => acc + item.qtd, 0);

    while (soma > totalCaixa) {
        let reduziu = false;
        for (let i = distribuicao.length - 1; i >= 0; i--) {
            if (i !== indiceAlterado && distribuicao[i].qtd > 0) {
                distribuicao[i].qtd -= 1;
                soma -= 1;
                reduziu = true;
                if (soma <= totalCaixa) break;
            }
        }
        if (!reduziu) {
            distribuicao[indiceAlterado].qtd -= 1;
            soma -= 1;
        }
    }

    return distribuicao;
}

function renderizarMenuCaixa(article, tamanhoCaixa) {
    const boxDistribuicao = article.querySelector(".distribuicao-sabores");
    const listaEl = article.querySelector(".lista-distribuicao");
    const contadorEl = article.querySelector(".contador-caixa");
    if (!boxDistribuicao || !listaEl || !contadorEl) return;

    const produtoKey = article.dataset.produto;
    const infoProd = NOMES_PRODUTOS[produtoKey] || { singular: "item", plural: "itens" };
    const rotuloItens = tamanhoCaixa === 1 ? infoProd.singular : infoProd.plural;

    let tituloCaixa = boxDistribuicao.querySelector(".titulo-caixa-dinamico");
    if (!tituloCaixa) {
        tituloCaixa = document.createElement("h4");
        tituloCaixa.className = "titulo-caixa-dinamico";
        boxDistribuicao.prepend(tituloCaixa);
    }
    tituloCaixa.textContent = `Monte sua caixa com ${tamanhoCaixa} ${rotuloItens}`;

    let subtituloCaixa = boxDistribuicao.querySelector(".subtitulo-caixa");
    if (!subtituloCaixa) {
        subtituloCaixa = document.createElement("p");
        subtituloCaixa.className = "subtitulo-caixa";
        subtituloCaixa.textContent = "Exemplo de distribuição:";
        tituloCaixa.insertAdjacentElement("afterend", subtituloCaixa);
    }

    const saboresRaw = (listaEl.dataset.sabores || "").split(",").map((s) => s.trim()).filter(Boolean);
    if (!saboresRaw.length) return;

    let estado = distribuirInicial(saboresRaw, tamanhoCaixa);
    article._estadoCaixa = { tamanhoCaixa, itens: estado };

    function pintarLinhas() {
        const somaAtual = estado.reduce((acc, item) => acc + item.qtd, 0);
        const pct = Math.min(100, Math.round((somaAtual / tamanhoCaixa) * 100));

        listaEl.innerHTML = "";
        estado.forEach((item, idx) => {
            const linha = document.createElement("div");
            linha.className = "linha-sabor-caixa";

            const nomeSpan = document.createElement("span");
            nomeSpan.className = "nome-sabor-caixa";
            nomeSpan.textContent = item.sabor;

            const controles = document.createElement("div");
            controles.className = "controles-qtd-caixa";

            const btnMenos = document.createElement("button");
            btnMenos.type = "button";
            btnMenos.className = "btn-caixa-qtd";
            btnMenos.setAttribute("aria-label", `Diminuir ${item.sabor}`);
            btnMenos.textContent = "−";
            btnMenos.addEventListener("click", () => {
                estado = ajustarDistribuicao(estado, idx, item.qtd - 1, tamanhoCaixa);
                article._estadoCaixa.itens = estado;
                pintarLinhas();
            });

            const valorSpan = document.createElement("span");
            valorSpan.className = "valor-sabor-caixa";
            valorSpan.textContent = String(item.qtd);

            const btnMais = document.createElement("button");
            btnMais.type = "button";
            btnMais.className = "btn-caixa-qtd";
            btnMais.setAttribute("aria-label", `Aumentar ${item.sabor}`);
            btnMais.textContent = "+";
            btnMais.addEventListener("click", () => {
                estado = ajustarDistribuicao(estado, idx, item.qtd + 1, tamanhoCaixa);
                article._estadoCaixa.itens = estado;
                pintarLinhas();
            });

            controles.append(btnMenos, valorSpan, btnMais);
            linha.append(nomeSpan, controles);
            listaEl.appendChild(linha);
        });

        contadorEl.innerHTML = `
            <div class="rodape-caixa">
                <div class="topo-progresso-caixa">
                    <span>${rotuloItens.charAt(0).toUpperCase() + rotuloItens.slice(1)} selecionados</span>
                    <span class="contador-progresso-caixa">${somaAtual}/${tamanhoCaixa}</span>
                </div>
                <div class="barra-progresso-trilho">
                    <div class="barra-progresso-preenchimento" style="width: ${pct}%"></div>
                </div>
            </div>
        `;
    }

    pintarLinhas();
}

function configurarControlesQuantidadeNaFrente() {
    document.querySelectorAll(".linha-formato-qtd").forEach((linha) => {
        const radio = linha.querySelector('input[type="radio"]');
        const inputQtd = linha.querySelector(".quantidade-formato");
        const btnMenos = linha.querySelector('.btn-qtd-frente[data-acao="menos"]');
        const btnMais = linha.querySelector('.btn-qtd-frente[data-acao="mais"]');

        if (!inputQtd) return;

        function atualizarQtd(novoValor) {
            const valorLimpo = Math.max(1, Number(novoValor) || 1);
            inputQtd.value = String(valorLimpo);
            if (radio && !radio.checked) {
                radio.checked = true;
                radio.dispatchEvent(new Event("change", { bubbles: true }));
            }
        }

        btnMenos?.addEventListener("click", () => atualizarQtd((Number(inputQtd.value) || 1) - 1));
        btnMais?.addEventListener("click", () => atualizarQtd((Number(inputQtd.value) || 1) + 1));
        inputQtd.addEventListener("change", () => atualizarQtd(inputQtd.value));
    });
}

function configurarAdicionaisFrutasEspeciais(article) {
    const btnAbrir = article.querySelector("#btn-abrir-frutas-especiais");
    const menuFrutas = article.querySelector("#menu-frutas-especiais");
    const resumoEl = article.querySelector("#resumo-adicionais-frutas");
    if (!btnAbrir || !menuFrutas) return;

    btnAbrir.addEventListener("click", () => {
        const vaiAbrir = menuFrutas.hidden;
        menuFrutas.hidden = !vaiAbrir;
        btnAbrir.setAttribute("aria-expanded", String(vaiAbrir));
    });

    function atualizarResumoFrutas() {
        let totalExtras = 0;
        const partes = [];

        article.querySelectorAll(".item-fruta-adicional").forEach((item) => {
            const fruta = item.dataset.fruta || "";
            const preco = Number(item.dataset.preco || 0);
            const qtd = Math.max(0, Number(item.querySelector(".qtd-fruta-extra")?.value || 0));
            if (qtd > 0) {
                totalExtras += preco * qtd;
                partes.push(`${qtd}x ${fruta}`);
            }
        });

        article._adicionaisFrutas = {
            valorUnitario: totalExtras,
            resumoTexto: partes.length ? partes.join(", ") : ""
        };

        if (resumoEl) {
            resumoEl.textContent = partes.length
                ? `Adicionais selecionados: ${partes.join(", ")} (+ ${formatarMoeda(totalExtras)} por unidade)`
                : "Adicionais selecionados: nenhum (R$ 0,00)";
        }
    }

    article.querySelectorAll(".item-fruta-adicional").forEach((item) => {
        const inputQtd = item.querySelector(".qtd-fruta-extra");
        const btnMenos = item.querySelector(".btn-diminuir-fruta");
        const btnMais = item.querySelector(".btn-aumentar-fruta");
        if (!inputQtd) return;

        btnMenos?.addEventListener("click", () => {
            inputQtd.value = String(Math.max(0, (Number(inputQtd.value) || 0) - 1));
            atualizarResumoFrutas();
        });

        btnMais?.addEventListener("click", () => {
            inputQtd.value = String((Number(inputQtd.value) || 0) + 1);
            atualizarResumoFrutas();
        });
    });

    atualizarResumoFrutas();
}

function configurarPresenteCarinho(article) {
    const radiosPresente = article.querySelectorAll('input[name="embrulho-presente"]');
    const campoCartao = article.querySelector("#campo-cartao-presente");
    if (!radiosPresente.length || !campoCartao) return;

    function atualizarVisibilidadeCartao() {
        const selecionado = article.querySelector('input[name="embrulho-presente"]:checked')?.value || "nao";
        campoCartao.hidden = selecionado !== "sim";
    }

    radiosPresente.forEach((radio) => radio.addEventListener("change", atualizarVisibilidadeCartao));
    atualizarVisibilidadeCartao();
}

function configurarProdutos() {
    const artigos = document.querySelectorAll(".produto");

    artigos.forEach((article) => {
        const radiosFormato = article.querySelectorAll('input[type="radio"][name^="formato-"]');
        const selecaoUnidade = article.querySelector(".selecao-unidade");
        const distribuicaoCaixa = article.querySelector(".distribuicao-sabores");

        if (selecaoUnidade) selecaoUnidade.hidden = true;
        if (distribuicaoCaixa) distribuicaoCaixa.hidden = true;

        if (article.dataset.produto === "donuts-especiais") {
            configurarAdicionaisFrutasEspeciais(article);
        }

        if (article.dataset.produto === "barra-carinho") {
            configurarPresenteCarinho(article);
        }

        radiosFormato.forEach((radio) => {
            radio.addEventListener("change", () => {
                if (!radio.checked) return;

                if (radio.value === "unidade") {
                    if (selecaoUnidade) selecaoUnidade.hidden = false;
                    if (distribuicaoCaixa) distribuicaoCaixa.hidden = true;
                    article._estadoCaixa = null;
                } else {
                    const tamanhoCaixa = obterTamanhoCaixa(radio.value);
                    if (selecaoUnidade) selecaoUnidade.hidden = true;
                    if (distribuicaoCaixa && tamanhoCaixa) {
                        distribuicaoCaixa.hidden = false;
                        renderizarMenuCaixa(article, tamanhoCaixa);
                    }
                }
            });
        });

        const btnAdicionar = article.querySelector(".botao-adicionar");
        if (btnAdicionar) {
            btnAdicionar.addEventListener("click", () => adicionarProdutoAoCarrinho(article));
        }
    });

    configurarControlesQuantidadeNaFrente();
}

function adicionarProdutoAoCarrinho(article) {
    const produtoKey = article.dataset.produto;
    const infoProd = NOMES_PRODUTOS[produtoKey] || { titulo: "Doce" };
    const radioSelecionado = article.querySelector('input[type="radio"][name^="formato-"]:checked');

    if (!radioSelecionado) {
        alert("Escolha uma opção de formato e quantidade antes de adicionar.");
        return;
    }

    const selectChoco = article.querySelector(".tipo-chocolate");
    const tipoChoco = selectChoco ? selectChoco.value : "";
    if (selectChoco && !tipoChoco) {
        alert("Selecione o tipo de chocolate.");
        return;
    }

    const precoBase = Number(radioSelecionado.dataset.preco || 0);
    const extraFrutasUnit = produtoKey === "donuts-especiais"
        ? Number(article._adicionaisFrutas?.valorUnitario || 0)
        : 0;
    const precoUnitario = precoBase + extraFrutasUnit;

    const linhaAtiva = article.querySelector('.linha-formato-qtd input[type="radio"]:checked')?.closest(".linha-formato-qtd");
    const inputQtd = linhaAtiva?.querySelector(".quantidade-formato");
    const qtdItens = Math.max(1, Number(inputQtd ? inputQtd.value : 1) || 1);

    let detalheSabores = "";
    let rotuloFormato = radioSelecionado.value;

    if (produtoKey === "barra-carinho") {
        const selectCarinho = article.querySelector("#sabor-barra-carinho");
        if (!selectCarinho || !selectCarinho.value) {
            alert("Escolha o sabor da Barra com Carinho.");
            return;
        }
        rotuloFormato = radioSelecionado.value === "unidade" ? "Unidade Gigante (25 × 14 cm)" : "Caixa presente com 4";
        detalheSabores = selectCarinho.value;
    } else if (radioSelecionado.value === "unidade") {
        rotuloFormato = "Unidade";
        const selectUnidade = article.querySelector(".sabor-unidade");
        if (selectUnidade) {
            if (!selectUnidade.value) {
                alert("Escolha o sabor/recheio da unidade.");
                return;
            }
            detalheSabores = selectUnidade.value;
        } else if (produtoKey === "donuts-frutas") {
            detalheSabores = "Todas as frutas (framboesa, kiwi, mirtilo, morango e uva)";
        } else if (produtoKey === "donuts-especiais") {
            detalheSabores = "Base de uva";
        }
    } else {
        const tam = obterTamanhoCaixa(radioSelecionado.value);
        rotuloFormato = `Caixa com ${tam}`;
        if (article._estadoCaixa && Array.isArray(article._estadoCaixa.itens)) {
            const soma = article._estadoCaixa.itens.reduce((acc, i) => acc + i.qtd, 0);
            if (soma !== tam) {
                alert(`A caixa precisa ter exatamente ${tam} itens selecionados (${soma}/${tam}).`);
                return;
            }
            detalheSabores = article._estadoCaixa.itens
                .filter((i) => i.qtd > 0)
                .map((i) => `${i.qtd}x ${i.sabor}`)
                .join(", ");
        } else if (produtoKey === "donuts-frutas") {
            detalheSabores = "Todas as frutas (framboesa, kiwi, mirtilo, morango e uva)";
        } else if (produtoKey === "donuts-especiais") {
            detalheSabores = "Base de uva";
        }
    }

    if (produtoKey === "donuts-especiais" && article._adicionaisFrutas?.resumoTexto) {
        detalheSabores = `${detalheSabores} + extras: ${article._adicionaisFrutas.resumoTexto}`;
    }

    let presenteDados = null;
    if (produtoKey === "barra-carinho") {
        const querPresente = article.querySelector('input[name="embrulho-presente"]:checked')?.value === "sim";
        if (querPresente) {
            const msgCartao = article.querySelector("#texto-cartao-presente")?.value.trim() || "";
            presenteDados = {
                embrulhado: true,
                cartao: msgCartao
            };
        }
    }

    carrinho.push({
        id: Date.now() + Math.random(),
        titulo: infoProd.titulo,
        formato: rotuloFormato,
        chocolate: tipoChoco,
        sabores: detalheSabores,
        presente: presenteDados,
        quantidade: qtdItens,
        precoUnitario,
        subtotal: precoUnitario * qtdItens
    });

    rotacionarFraseDoce();
    atualizarCarrinho();
}

function calcularFrete(subtotal) {
    const tipoPedido = document.querySelector('input[name="tipo-pedido"]:checked')?.value || "imediato";
    const selectRegiao = document.getElementById("regiao-entrega");
    const opcaoRegiao = selectRegiao?.selectedOptions?.[0];
    const regiaoNome = selectRegiao?.value || "";
    const freteTabela = Number(opcaoRegiao?.dataset?.frete || 0);

    if (subtotal <= 0) {
        return { valor: 0, texto: "A calcular", regiao: regiaoNome };
    }

    if (subtotal >= LIMITE_FRETE_GRATIS) {
        return { valor: 0, texto: "Grátis", regiao: regiaoNome || "Entrega" };
    }

    if (regiaoNome.toLowerCase().includes("guará")) {
        return { valor: 0, texto: "Grátis (Guará)", regiao: regiaoNome };
    }

    if (tipoPedido === "encomenda" && !regiaoNome) {
        return { valor: 0, texto: "Selecione o bairro", regiao: "" };
    }

    return {
        valor: freteTabela,
        texto: freteTabela === 0 ? "Grátis" : formatarMoeda(freteTabela),
        regiao: regiaoNome || "Entrega imediata"
    };
}

function atualizarCarrinho() {
    const listaCarrinho = document.getElementById("itens-carrinho");
    const subtotalEl = document.getElementById("subtotal-pedido");
    const freteEl = document.getElementById("frete-pedido");
    const totalEl = document.getElementById("total-pedido");
    const dadosCliente = document.getElementById("dados-cliente");

    if (!listaCarrinho || !subtotalEl || !freteEl || !totalEl) return;

    if (carrinho.length === 0) {
        listaCarrinho.innerHTML = `
            <p class="carrinho-vazio">Seu pedido ainda está vazio.</p>
            <p>Escolha seus docinhos acima para começar.</p>
        `;
        subtotalEl.textContent = formatarMoeda(0);
        freteEl.textContent = "A calcular";
        totalEl.textContent = formatarMoeda(0);
        if (dadosCliente) dadosCliente.hidden = true;
        return;
    }

    if (dadosCliente) dadosCliente.hidden = false;

    listaCarrinho.innerHTML = "";
    let subtotal = 0;

    carrinho.forEach((item) => {
        subtotal += item.subtotal;
        const linha = document.createElement("div");
        linha.className = "item-carrinho-linha";

        const infoDiv = document.createElement("div");
        const chocoTexto = item.chocolate ? ` (${item.chocolate})` : "";
        const saboresTexto = item.sabores ? `<br><small>${item.sabores}</small>` : "";
        const presenteTexto = item.presente?.embrulhado
            ? `<br><small>🎀 Embrulhado para presente${item.presente.cartao ? ` — Cartão: "${item.presente.cartao}"` : ""}</small>`
            : "";

        infoDiv.innerHTML = `<strong>${item.quantidade}x ${item.titulo}</strong> — ${item.formato}${chocoTexto}${saboresTexto}${presenteTexto}`;

        const direitaDiv = document.createElement("div");
        direitaDiv.style.display = "flex";
        direitaDiv.style.alignItems = "center";
        direitaDiv.style.gap = "8px";

        const precoSpan = document.createElement("span");
        precoSpan.textContent = formatarMoeda(item.subtotal);

        const btnRemover = document.createElement("button");
        btnRemover.type = "button";
        btnRemover.className = "btn-remover-item";
        btnRemover.textContent = "Remover";
        btnRemover.addEventListener("click", () => {
            carrinho = carrinho.filter((c) => c.id !== item.id);
            atualizarCarrinho();
        });

        direitaDiv.append(precoSpan, btnRemover);
        linha.append(infoDiv, direitaDiv);
        listaCarrinho.appendChild(linha);
    });

    const freteInfo = calcularFrete(subtotal);
    const total = subtotal + freteInfo.valor;

    subtotalEl.textContent = formatarMoeda(subtotal);
    freteEl.textContent = freteInfo.texto;
    totalEl.textContent = formatarMoeda(total);
}

function atualizarFluxoPedido() {
    const tipoPedido = document.querySelector('input[name="tipo-pedido"]:checked')?.value || "imediato";
    const ehEncomenda = tipoPedido === "encomenda";

    const avisoEncomenda = document.getElementById("aviso-encomenda");
    const avisoImediata = document.getElementById("aviso-entrega-imediata");
    const campoDataEncomenda = document.getElementById("campo-data-encomenda");
    const campoPeriodoEncomenda = document.getElementById("campo-periodo-encomenda");
    const opcoesCpfImediato = document.getElementById("opcoes-cpf-imediato");
    const grupoInputCpf = document.getElementById("grupo-input-cpf");
    const querCpfNota = document.getElementById("quer-cpf-nota");
    const labelCpf = document.getElementById("label-cpf-cliente");

    if (avisoEncomenda) avisoEncomenda.hidden = !ehEncomenda;
    if (avisoImediata) avisoImediata.hidden = ehEncomenda;
    if (campoDataEncomenda) campoDataEncomenda.hidden = !ehEncomenda;
    if (campoPeriodoEncomenda) campoPeriodoEncomenda.hidden = !ehEncomenda;

    if (opcoesCpfImediato) opcoesCpfImediato.hidden = ehEncomenda;
    if (labelCpf) {
        labelCpf.textContent = ehEncomenda ? "CPF (obrigatório para encomenda)" : "CPF";
    }
    if (grupoInputCpf) {
        grupoInputCpf.hidden = ehEncomenda ? false : !Boolean(querCpfNota?.checked);
    }

    atualizarCarrinho();
}

function rotacionarFraseDoce() {
    const fraseEl = document.getElementById("frase-pedido");
    if (!fraseEl) return;

    try {
        const frases = JSON.parse(fraseEl.dataset.frases || "[]");
        if (Array.isArray(frases) && frases.length > 0) {
            indiceFrase = (indiceFrase + 1) % frases.length;
            fraseEl.textContent = frases[indiceFrase];
        }
    } catch (_) {
        // Mantém frase atual
    }
}

function configurarEscritaCaneta() {
    const titulos = document.querySelectorAll(".titulo-escrita");
    if (!titulos.length) return;

    titulos.forEach((el) => {
        el.dataset.textoOriginal = el.dataset.texto || el.textContent.trim();
        el.textContent = "";
    });

    function animarTitulo(el) {
        if (el.dataset.animado === "true") return;
        el.dataset.animado = "true";

        const texto = el.dataset.textoOriginal || "";
        el.textContent = "";
        el.classList.add("escrevendo");

        let i = 0;
        const intervalo = setInterval(() => {
            el.textContent += texto.charAt(i);
            i += 1;
            if (i >= texto.length) {
                clearInterval(intervalo);
                el.classList.remove("escrevendo");
                el.classList.add("escrito");
            }
        }, 55);
    }

    if ("IntersectionObserver" in window) {
        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        animarTitulo(entry.target);
                        observer.unobserve(entry.target);
                    }
                });
            },
            { threshold: 0.25 }
        );
        titulos.forEach((el) => observer.observe(el));
    } else {
        titulos.forEach(animarTitulo);
    }
}

function configurarCliquesBotoes() {
    document.querySelectorAll(".botao").forEach((btn) => {
        btn.addEventListener("click", () => {
            btn.classList.remove("clicado");
            void btn.offsetWidth;
            btn.classList.add("clicado");
            setTimeout(() => btn.classList.remove("clicado"), 220);
        });
    });
}

function aplicarDisponibilidadeNoCardapio() {
    const indisponiveisSet = new Set(estadoLoja.indisponiveis || []);

    document.querySelectorAll("[data-item-id]").forEach((el) => {
        const idItem = el.dataset.itemId || "";
        const badge = el.querySelector("[data-status-badge]") || (el.hasAttribute("data-status-badge") ? el : null);
        if (!badge) return;

        const estaIndisp = indisponiveisSet.has(idItem);
        badge.textContent = estaIndisp ? "Indisponível" : "Disponível";
        badge.classList.toggle("disponivel", !estaIndisp);
        badge.classList.toggle("indisponivel", estaIndisp);
    });

    const badgeCarinho = document.getElementById("badge-status-barra-carinho");
    if (badgeCarinho) {
        const estaIndisp = indisponiveisSet.has("barra-carinho:Disponibilidade geral");
        badgeCarinho.textContent = estaIndisp ? "Indisponível" : "Disponível";
        badgeCarinho.classList.toggle("disponivel", !estaIndisp);
        badgeCarinho.classList.toggle("indisponivel", estaIndisp);
    }
}

function renderizarNovidades() {
    const container = document.getElementById("balao-novidades");
    if (!container) return;

    const nov = estadoLoja.novidade || {};
    if (!nov.ativa || (!nov.dataEspecial && !nov.titulo && !nov.descricao && !nov.imagem)) {
        container.innerHTML = `<p class="novidades-vazio">✨ Aguarde para novas novidades! ✨</p>`;
        return;
    }

    const tagHtml = nov.dataEspecial ? `<span class="novidade-ativa-tag">${nov.dataEspecial}</span>` : "";
    const tituloHtml = nov.titulo ? `<h3>${nov.titulo}</h3>` : "";
    const descHtml = nov.descricao ? `<p>${nov.descricao}</p>` : "";
    const imgHtml = nov.imagem ? `<img src="${nov.imagem}" alt="${nov.titulo || "Novidade especial"}" loading="lazy">` : "";

    container.innerHTML = `${tagHtml}${tituloHtml}${descHtml}${imgHtml}`;
}

function configurarChatFlutuante() {
    const btnAbrir = document.getElementById("btn-abrir-chat");
    const janela = document.getElementById("janela-chat-cliente");
    const btnFechar = document.getElementById("btn-fechar-chat");
    const btnApagar = document.getElementById("btn-encerrar-chat");
    const btnLocalizacao = document.getElementById("btn-enviar-localizacao");
    const formChat = document.getElementById("form-chat-cliente");
    const inputChat = document.getElementById("input-mensagem-chat");
    const areaMensagens = document.getElementById("chat-mensagens");

    if (!btnAbrir || !janela || !areaMensagens) return;

    // Garante que comece sempre fechado
    janela.hidden = true;
    btnAbrir.setAttribute("aria-expanded", "false");

    const mensagemInicial = "Olá! Aqui é a Laila. Se precisar, envie uma mensagem e/ou compartilhe sua localização aqui para a entrega.";

    function limparConversa() {
        areaMensagens.innerHTML = `<div class="mensagem-chat mensagem-loja">${mensagemInicial}</div>`;
    }

    function adicionarMensagem(texto, autor = "cliente") {
        const msg = document.createElement("div");
        msg.className = `mensagem-chat ${autor === "loja" ? "mensagem-loja" : "mensagem-cliente"}`;
        msg.textContent = texto;
        areaMensagens.appendChild(msg);
        areaMensagens.scrollTop = areaMensagens.scrollHeight;
    }

    function responderPergunta(texto) {
        const t = texto.toLowerCase();
        let resposta = "Recebi sua mensagem! Se quiser agilizar ou falar direto comigo, podemos seguir por aqui ou no WhatsApp.";

        if (t.includes("atrasado")) {
            resposta = "Pedidos imediatos têm previsão de até 1 hora após a confirmação. Vou verificar o andamento da sua entrega!";
        } else if (t.includes("cancelar")) {
            resposta = "Se o pedido ainda não saiu para entrega, me avise por aqui ou no WhatsApp para verificarmos o cancelamento.";
        } else if (t.includes("agendar")) {
            resposta = "Para entregas agendadas/encomendas, escolha a data e o período (Manhã ou Tarde) no pedido; o fechamento exige sinal de 50%.";
        } else if (t.includes("notificada") || t.includes("notificado")) {
            resposta = "Assim que o pedido segue para entrega, avisamos. Compartilhe sua localização abaixo se quiser facilitar a entrega.";
        } else if (t.includes("localização") || t.includes("localizacao")) {
            resposta = "Se o botão de localização não abrir ou falhar, você pode digitar seu endereço completo com CEP e ponto de referência aqui mesmo.";
        } else if (t.includes("como funciona")) {
            resposta = "Funcionamos de segunda a sexta, das 09h às 18h, somente com entrega (pedido mínimo R$ 40,00; frete grátis a partir de R$ 65,00 ou no Guará).";
        }

        setTimeout(() => adicionarMensagem(resposta, "loja"), 260);
    }

    btnAbrir.addEventListener("click", () => {
        const vaiAbrir = janela.hidden;
        janela.hidden = !vaiAbrir;
        btnAbrir.setAttribute("aria-expanded", String(vaiAbrir));
        if (vaiAbrir) inputChat?.focus();
    });

    btnFechar?.addEventListener("click", () => {
        janela.hidden = true;
        btnAbrir.setAttribute("aria-expanded", "false");
    });

    btnApagar?.addEventListener("click", () => {
        limparConversa();
    });

    document.querySelectorAll(".btn-pergunta-rapida").forEach((btn) => {
        btn.addEventListener("click", () => {
            const pergunta = btn.dataset.pergunta || btn.textContent.trim();
            if (!pergunta) return;
            adicionarMensagem(pergunta, "cliente");
            responderPergunta(pergunta);
        });
    });

    btnLocalizacao?.addEventListener("click", () => {
        if (!navigator.geolocation) {
            adicionarMensagem("Seu navegador não suporta localização automática. Digite seu endereço com CEP por aqui!", "loja");
            return;
        }

        adicionarMensagem("Solicitando minha localização...", "cliente");
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const { latitude, longitude } = pos.coords;
                const urlMaps = `https://maps.google.com/?q=${latitude.toFixed(6)},${longitude.toFixed(6)}`;
                adicionarMensagem(`📍 Localização: ${urlMaps}`, "cliente");
                setTimeout(() => {
                    adicionarMensagem("Localização anotada! Se quiser, adicione número, complemento ou referência.", "loja");
                }, 260);
            },
            () => {
                adicionarMensagem("Não foi possível acessar a localização agora. Você pode escrever seu endereço ou CEP aqui mesmo.", "loja");
            }
        );
    });

    formChat?.addEventListener("submit", (e) => {
        e.preventDefault();
        const texto = inputChat?.value.trim() || "";
        if (!texto) return;
        adicionarMensagem(texto, "cliente");
        inputChat.value = "";
        responderPergunta(texto);
    });
}

function configurarModoEdicaoProtegido() {
    const gatilho = document.getElementById("btn-gatilho-admin");
    const modal = document.getElementById("modal-admin-loja");
    const btnFechar = document.getElementById("btn-fechar-admin");
    const telaLogin = document.getElementById("admin-tela-login");
    const telaEdicao = document.getElementById("admin-tela-edicao");
    const inputSenha = document.getElementById("input-senha-admin");
    const btnEntrar = document.getElementById("btn-entrar-admin");
    const erroSenha = document.getElementById("erro-senha-admin");
    const listaDisp = document.getElementById("lista-edicao-disponibilidade");
    const inputFoto = document.getElementById("admin-novidade-foto");
    const btnSalvar = document.getElementById("btn-salvar-admin");

    if (!gatilho || !modal) return;

    // Garante que o modal e a tela de edição comecem escondidos
    modal.hidden = true;
    if (telaLogin) telaLogin.hidden = false;
    if (telaEdicao) telaEdicao.hidden = true;
    if (erroSenha) erroSenha.hidden = true;

    function preencherCamposEdicao() {
        const nov = estadoLoja.novidade || {};
        fotoNovidadeTemporaria = nov.imagem || "";

        const chkAtiva = document.getElementById("admin-novidade-ativa");
        const inpData = document.getElementById("admin-novidade-data");
        const inpTitulo = document.getElementById("admin-novidade-titulo");
        const inpDesc = document.getElementById("admin-novidade-descricao");
        const inpNovaSenha = document.getElementById("admin-nova-senha");

        if (chkAtiva) chkAtiva.checked = Boolean(nov.ativa);
        if (inpData) inpData.value = nov.dataEspecial || "";
        if (inpTitulo) inpTitulo.value = nov.titulo || "";
        if (inpDesc) inpDesc.value = nov.descricao || "";
        if (inpNovaSenha) inpNovaSenha.value = "";
        if (inputFoto) inputFoto.value = "";
    }

    function renderizarListaDisponibilidade() {
        if (!listaDisp) return;
        listaDisp.innerHTML = "";

        const indisponiveisSet = new Set(estadoLoja.indisponiveis || []);
        const itens = document.querySelectorAll(".lista-cardapio-sabores li[data-item-id]");

        itens.forEach((li) => {
            const itemId = li.dataset.itemId || "";
            const nomeItem = li.querySelector("span")?.textContent.trim() || itemId;
            const estaIndisp = indisponiveisSet.has(itemId);

            const linha = document.createElement("div");
            linha.className = "linha-edicao-item";

            const spanNome = document.createElement("span");
            spanNome.textContent = nomeItem;

            const btnToggle = document.createElement("button");
            btnToggle.type = "button";
            btnToggle.className = `btn-toggle-disp status-sabor ${estaIndisp ? "indisponivel" : "disponivel"}`;
            btnToggle.textContent = estaIndisp ? "Indisponível" : "Disponível";

            btnToggle.addEventListener("click", () => {
                const atual = new Set(estadoLoja.indisponiveis || []);
                if (atual.has(itemId)) {
                    atual.delete(itemId);
                } else {
                    atual.add(itemId);
                }
                estadoLoja.indisponiveis = Array.from(atual);
                salvarEstadoLoja();
                aplicarDisponibilidadeNoCardapio();
                renderizarListaDisponibilidade();
            });

            linha.append(spanNome, btnToggle);
            listaDisp.appendChild(linha);
        });
    }

    gatilho.addEventListener("click", () => {
        modal.hidden = false;
        if (telaLogin) telaLogin.hidden = false;
        if (telaEdicao) telaEdicao.hidden = true;
        if (erroSenha) erroSenha.hidden = true;
        if (inputSenha) {
            inputSenha.value = "";
            inputSenha.focus();
        }
    });

    btnFechar?.addEventListener("click", () => {
        modal.hidden = true;
    });

    modal.addEventListener("click", (e) => {
        if (e.target === modal) {
            modal.hidden = true;
        }
    });

    btnEntrar?.addEventListener("click", () => {
        const senhaDigitada = inputSenha?.value || "";
        if (senhaDigitada === estadoLoja.senha) {
            if (erroSenha) erroSenha.hidden = true;
            if (telaLogin) telaLogin.hidden = true;
            if (telaEdicao) telaEdicao.hidden = false;
            preencherCamposEdicao();
            renderizarListaDisponibilidade();
        } else if (erroSenha) {
            erroSenha.hidden = false;
        }
    });

    inputSenha?.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
            btnEntrar?.click();
        }
    });

    inputFoto?.addEventListener("change", () => {
        const arquivo = inputFoto.files?.[0];
        if (!arquivo) return;
        const leitor = new FileReader();
        leitor.onload = () => {
            if (typeof leitor.result === "string") {
                fotoNovidadeTemporaria = leitor.result;
            }
        };
        leitor.readAsDataURL(arquivo);
    });

    btnSalvar?.addEventListener("click", () => {
        const chkAtiva = document.getElementById("admin-novidade-ativa");
        const dataEspecial = document.getElementById("admin-novidade-data")?.value.trim() || "";
        const titulo = document.getElementById("admin-novidade-titulo")?.value.trim() || "";
        const descricao = document.getElementById("admin-novidade-descricao")?.value.trim() || "";
        const novaSenha = document.getElementById("admin-nova-senha")?.value || "";

        estadoLoja.novidade = {
            ativa: Boolean(chkAtiva?.checked),
            dataEspecial,
            titulo,
            descricao,
            imagem: fotoNovidadeTemporaria
        };

        if (novaSenha.trim()) {
            estadoLoja.senha = novaSenha.trim();
        }

        salvarEstadoLoja();
        renderizarNovidades();
        alert("Alterações salvas com sucesso!");
        modal.hidden = true;
    });
}

function iniciarCronometroEntregaImediata() {
    const painel = document.getElementById("painel-cronometro-entrega");
    const relogio = document.getElementById("relogio-cronometro");
    const horarioLimiteEl = document.getElementById("horario-limite-entrega");
    if (!painel || !relogio) return;

    const duracaoMs = 60 * 60 * 1000;
    const alvo = Date.now() + duracaoMs;
    const horaLimite = new Date(alvo).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

    painel.hidden = false;
    if (horarioLimiteEl) {
        horarioLimiteEl.textContent = `Previsão máxima de entrega: até ${horaLimite}.`;
    }

    function atualizarRelogio() {
        const restante = Math.max(0, alvo - Date.now());
        const totalSeg = Math.floor(restante / 1000);
        const horas = String(Math.floor(totalSeg / 3600)).padStart(2, "0");
        const mins = String(Math.floor((totalSeg % 3600) / 60)).padStart(2, "0");
        const segs = String(totalSeg % 60).padStart(2, "0");
        relogio.textContent = `${horas}:${mins}:${segs}`;

        if (restante <= 0) {
            clearInterval(timer);
        }
    }

    atualizarRelogio();
    const timer = setInterval(atualizarRelogio, 1000);
}

function finalizarPedidoWhatsApp() {
    if (carrinho.length === 0) {
        alert("Adicione pelo menos um doce ao seu pedido antes de finalizar.");
        return;
    }

    const nome = document.getElementById("nome-cliente")?.value.trim() || "";
    const pagamento = document.getElementById("forma-pagamento")?.value || "";
    const tipoPedido = document.querySelector('input[name="tipo-pedido"]:checked')?.value || "imediato";
    const ehEncomenda = tipoPedido === "encomenda";

    if (!nome) {
        alert("Por favor, digite seu nome.");
        document.getElementById("nome-cliente")?.focus();
        return;
    }

    const telefone = document.getElementById("telefone-cliente")?.value.trim() || "";
    const regiao = document.getElementById("regiao-entrega")?.value || "";
    const endereco = document.getElementById("endereco-entrega")?.value.trim() || "";
    const cpf = document.getElementById("cpf-cliente")?.value.trim() || "";
    const obs = document.getElementById("observacoes-pedido")?.value.trim() || "";

    if (!endereco) {
        alert("Por favor, informe o endereço completo com CEP.");
        document.getElementById("endereco-entrega")?.focus();
        return;
    }

    if (ehEncomenda && !cpf) {
        alert("Para encomendas, o CPF é obrigatório.");
        document.getElementById("cpf-cliente")?.focus();
        return;
    }

    if (!pagamento) {
        alert("Por favor, selecione a forma de pagamento.");
        document.getElementById("forma-pagamento")?.focus();
        return;
    }

    const subtotal = carrinho.reduce((acc, item) => acc + item.subtotal, 0);
    if (subtotal < PEDIDO_MINIMO_ENTREGA) {
        alert(`O pedido mínimo para entrega é de ${formatarMoeda(PEDIDO_MINIMO_ENTREGA)}.`);
        return;
    }

    const freteInfo = calcularFrete(subtotal);
    const total = subtotal + freteInfo.valor;
    const fraseFinal = document.getElementById("frase-pedido")?.textContent.trim() || "";

    let linhas = [
        `*Pedido Hamorym*`,
        `Cliente: *${nome}*`,
        `Tipo: ${ehEncomenda ? "Encomenda" : "Pedido imediato (até 1h)"}`
    ];

    if (telefone) linhas.push(`Telefone: ${telefone}`);
    if (regiao) linhas.push(`Bairro: ${regiao}`);
    linhas.push(`Endereço: ${endereco}`);
    if (cpf) linhas.push(`CPF: ${cpf}`);

    if (ehEncomenda) {
        const dataEnc = document.getElementById("data-encomenda")?.value || "";
        const periodoEnc = document.getElementById("periodo-encomenda")?.value || "";
        if (dataEnc) linhas.push(`Data da encomenda: ${dataEnc}`);
        if (periodoEnc) linhas.push(`Período: ${periodoEnc}`);
    }

    linhas.push("", `*Itens do pedido:*`);
    carrinho.forEach((item) => {
        const choco = item.chocolate ? ` (${item.chocolate})` : "";
        linhas.push(`• ${item.quantidade}x ${item.titulo} — ${item.formato}${choco}`);
        if (item.sabores) linhas.push(`  Detalhes: ${item.sabores}`);
        if (item.presente?.embrulhado) {
            linhas.push(`  Embrulho de presente: Sim${item.presente.cartao ? ` | Cartão: "${item.presente.cartao}"` : ""}`);
        }
    });

    linhas.push(
        "",
        `Subtotal: ${formatarMoeda(subtotal)}`,
        `Entrega: ${freteInfo.texto}`,
        `*Total: ${formatarMoeda(total)}*`,
        `Pagamento: ${pagamento}`
    );

    if (ehEncomenda) {
        linhas.push(`Pagamento encomenda: 50% antes e 50% na entrega.`);
    }

    if (obs) {
        linhas.push(`Observações: ${obs}`);
    }

    if (fraseFinal) {
        linhas.push("", `_${fraseFinal}_`);
    }

    if (!ehEncomenda) {
        iniciarCronometroEntregaImediata();
    }

    const url = `https://wa.me/${WHATSAPP_NUMERO}?text=${encodeURIComponent(linhas.join("\n"))}`;
    window.open(url, "_blank", "noopener,noreferrer");
}

document.addEventListener("DOMContentLoaded", () => {
    aplicarDisponibilidadeNoCardapio();
    renderizarNovidades();
    configurarProdutos();
    configurarEscritaCaneta();
    configurarCliquesBotoes();
    configurarChatFlutuante();
    configurarModoEdicaoProtegido();

    document.querySelectorAll('input[name="tipo-pedido"]').forEach((radio) => {
        radio.addEventListener("change", atualizarFluxoPedido);
    });

    document.getElementById("quer-cpf-nota")?.addEventListener("change", atualizarFluxoPedido);
    document.getElementById("regiao-entrega")?.addEventListener("change", atualizarCarrinho);
    document.getElementById("finalizar-pedido")?.addEventListener("click", finalizarPedidoWhatsApp);

    atualizarFluxoPedido();
});