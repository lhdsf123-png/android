import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import pg from 'pg';
import PDFDocument from 'pdfkit';

const { Pool } = pg;

const app = express();
const PORT = process.env.PORT || 3333;

if (!process.env.DATABASE_URL) {
  console.error('ERRO: DATABASE_URL não definida no arquivo .env');
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

app.use(cors());
app.use(express.json({ limit: '15mb' }));

async function initDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS products (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      price NUMERIC(10, 2) NOT NULL,
      category TEXT DEFAULT 'aparelhos',
      condition TEXT DEFAULT 'Novo',
      compatible_model TEXT DEFAULT '',
      image_url TEXT DEFAULT '',
      in_stock BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);
}

function buildOrderReceiptPdfBuffer({ orderCode, customerName, items, total }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    const chunks = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const formatBRL = (val) =>
      Number(val).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

    doc.fontSize(20).fillColor('#0284c7').text('GN THEC');
    doc.fontSize(11).fillColor('#334155').text(`Comprovante de Pedido · Código: ${orderCode}`);
    doc.text(`Data: ${new Date().toLocaleString('pt-BR')}`);
    if (customerName) {
      doc.text(`Cliente: ${customerName}`);
    }
    doc.moveDown(1);

    doc.fontSize(12).fillColor('#0f172a').text('Produtos Escolhidos:', { underline: true });
    doc.moveDown(0.5);

    items.forEach((item) => {
      const qty = Number(item.quantity) || 1;
      const unitPrice = Number(item.price) || 0;
      const subtotal = qty * unitPrice;

      doc
        .fontSize(10.5)
        .fillColor('#1e293b')
        .text(
          `${qty}x ${item.name} — Unitário: ${formatBRL(unitPrice)} — Subtotal: ${formatBRL(subtotal)}`
        );
      doc.moveDown(0.3);
    });

    doc.moveDown(0.8);
    doc.fontSize(14).fillColor('#0284c7').text(`TOTAL DA COMPRA: ${formatBRL(total)}`, {
      align: 'right',
    });

    doc.end();
  });
}

app.get('/', (_req, res) => {
  res.json({ ok: true, service: 'API GN THEC', database: 'supabase' });
});

app.get('/api/products', async (_req, res) => {
  try {
    const result = await pool.query('SELECT * FROM products ORDER BY id DESC');
    res.json(result.rows);
  } catch (err) {
    console.error('Erro ao buscar produtos:', err);
    res.status(500).json({ error: 'Erro ao carregar produtos.' });
  }
});

app.post('/api/products', async (req, res) => {
  try {
    const { name, description, price, category, condition, compatible_model, image_url } = req.body || {};
    if (!name || price === undefined || Number.isNaN(Number(price))) {
      return res.status(400).json({ error: 'Nome e preço válido são obrigatórios.' });
    }

    const result = await pool.query(
      `INSERT INTO products (name, description, price, category, condition, compatible_model, image_url, in_stock)
       VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
       RETURNING *`,
      [
        String(name).trim(),
        String(description || '').trim(),
        Number(price),
        String(category || 'aparelhos').trim(),
        String(condition || 'Novo').trim(),
        String(compatible_model || '').trim(),
        String(image_url || '').trim(),
      ]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Erro ao criar produto:', err);
    res.status(500).json({ error: 'Erro ao cadastrar produto.' });
  }
});

app.put('/api/products/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const currentRes = await pool.query('SELECT * FROM products WHERE id = $1', [id]);
    if (currentRes.rows.length === 0) {
      return res.status(404).json({ error: 'Produto não encontrado.' });
    }
    const current = currentRes.rows[0];
    const body = req.body || {};

    const nextName = body.name !== undefined ? String(body.name).trim() : current.name;
    const nextDesc = body.description !== undefined ? String(body.description).trim() : current.description;
    const nextPrice = body.price !== undefined ? Number(body.price) : Number(current.price);
    const nextCategory = body.category !== undefined ? String(body.category).trim() : current.category;
    const nextCondition = body.condition !== undefined ? String(body.condition).trim() : current.condition;
    const nextModel =
      body.compatible_model !== undefined ? String(body.compatible_model).trim() : current.compatible_model;
    const nextImage = body.image_url !== undefined ? String(body.image_url).trim() : current.image_url;
    const nextStock = body.in_stock !== undefined ? Boolean(body.in_stock) : Boolean(current.in_stock);

    const updated = await pool.query(
      `UPDATE products
       SET name = $1, description = $2, price = $3, category = $4, condition = $5,
           compatible_model = $6, image_url = $7, in_stock = $8
       WHERE id = $9
       RETURNING *`,
      [nextName, nextDesc, nextPrice, nextCategory, nextCondition, nextModel, nextImage, nextStock, id]
    );

    res.json(updated.rows[0]);
  } catch (err) {
    console.error('Erro ao atualizar produto:', err);
    res.status(500).json({ error: 'Erro ao atualizar produto.' });
  }
});

app.delete('/api/products/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await pool.query('DELETE FROM products WHERE id = $1 RETURNING id', [id]);
    if (deleted.rows.length === 0) {
      return res.status(404).json({ error: 'Produto não encontrado.' });
    }
    res.json({ ok: true, id: deleted.rows[0].id });
  } catch (err) {
    console.error('Erro ao excluir produto:', err);
    res.status(500).json({ error: 'Erro ao excluir produto.' });
  }
});

app.post('/api/orders/send-pdf', async (req, res) => {
  try {
    const { customerName, items } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'O carrinho está vazio.' });
    }

    const total = items.reduce(
      (sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 1),
      0
    );
    const orderCode = `GN-${Date.now()}`;
    const pdfBuffer = await buildOrderReceiptPdfBuffer({
      orderCode,
      customerName: (customerName || '').trim(),
      items,
      total,
    });

    const whatsappApiUrl = process.env.WHATSAPP_API_URL;
    const whatsappApiToken = process.env.WHATSAPP_API_TOKEN;
    const vendorPhone = process.env.VENDOR_WHATSAPP || '5564992516779';

    if (!whatsappApiUrl) {
      return res.status(501).json({
        error: 'Configure WHATSAPP_API_URL no .env do servidor para envio automático do PDF.',
      });
    }

    const formData = new FormData();
    formData.append('phone', vendorPhone);
    formData.append('fileName', `comprovante-${orderCode}.pdf`);
    formData.append('caption', `Novo pedido ${orderCode} — Total: R$ ${total.toFixed(2)}`);
    formData.append(
      'document',
      new Blob([pdfBuffer], { type: 'application/pdf' }),
      `comprovante-${orderCode}.pdf`
    );

    const headers = {};
    if (whatsappApiToken) {
      headers.Authorization = `Bearer ${whatsappApiToken}`;
    }

    const waResponse = await fetch(whatsappApiUrl, {
      method: 'POST',
      headers,
      body: formData,
    });

    if (!waResponse.ok) {
      const errText = await waResponse.text().catch(() => '');
      throw new Error(`Falha ao enviar PDF para o WhatsApp: ${errText}`);
    }

    res.json({ ok: true, orderCode, total });
  } catch (err) {
    console.error('Erro no envio automático do PDF:', err);
    res.status(500).json({ error: 'Não foi possível enviar o PDF automaticamente.' });
  }
});

initDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`API GN THEC rodando na porta ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Falha ao inicializar banco de dados:', err);
    process.exit(1);
  });
