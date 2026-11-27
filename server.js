const express = require('express');
const { Pool } = require('pg');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Rotas visuais
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/respostas', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'respostas.html'));
});

// Configuração do PostgreSQL (Railway injeta DATABASE_URL automaticamente)
let pool = null;
if (process.env.DATABASE_URL) {
    const isLocal = process.env.DATABASE_URL.includes('localhost') || process.env.DATABASE_URL.includes('127.0.0.1');
    pool = new Pool({
        connectionString: process.env.DATABASE_URL,
        ssl: isLocal ? false : { rejectUnauthorized: false }
    });

    // Cria tabela automaticamente se não existir
    const initDb = async () => {
        try {
            await pool.query(`
                CREATE TABLE IF NOT EXISTS respostas_chamado (
                    id SERIAL PRIMARY KEY,
                    energia VARCHAR(255) NOT NULL,
                    estilo VARCHAR(255) NOT NULL,
                    local VARCHAR(255) NOT NULL,
                    obs TEXT,
                    criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                );
            `);
            console.log('✓ Banco de dados pronto (tabela respostas_chamado)');
        } catch (err) {
            console.error('Erro ao inicializar tabela no banco:', err.message);
        }
    };
    initDb();
} else {
    console.warn('Aviso: DATABASE_URL não definida. As respostas não serão salvas no banco até conectar um PostgreSQL.');
}

// Endpoint para receber e processar a resposta do formulário
app.post('/api/respostas', async (req, res) => {
    const { energia, estilo, local, obs } = req.body;

    if (!energia || !estilo || !local) {
        return res.status(400).json({ error: 'Campos obrigatórios ausentes' });
    }

    if (!pool) {
        return res.status(503).json({ error: 'Banco de dados não configurado' });
    }

    try {
        const result = await pool.query(
            `INSERT INTO respostas_chamado (energia, estilo, local, obs) VALUES ($1, $2, $3, $4) RETURNING id`,
            [energia, estilo, local, obs || null]
        );
        return res.json({ success: true, id: result.rows[0].id });
    } catch (dbErr) {
        console.error('Erro ao salvar no banco:', dbErr.message);
        return res.status(500).json({ error: 'Erro interno ao salvar no banco' });
    }
});

// Endpoint para você consultar as respostas salvas
app.get('/api/respostas', async (req, res) => {
    if (!pool) {
        return res.status(503).json({ error: 'Banco de dados não configurado' });
    }
    try {
        const result = await pool.query('SELECT * FROM respostas_chamado ORDER BY criado_em DESC');
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.listen(PORT, () => {
    console.log(`Servidor rodando na porta ${PORT}`);
});
