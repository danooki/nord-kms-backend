# MongoDB Schema Design

## Collections Structure

### 1. `users` Collection
```javascript
{
  _id: ObjectId,
  email: String (unique, indexed),
  passwordHash: String,
  role: String, // 'public', 'registered', 'seller'
  createdAt: Date,
  updatedAt: Date
}
```

### 2. `wikiArticles` Collection
```javascript
{
  _id: ObjectId,
  title: String,
  content: String,
  categoryId: ObjectId (reference to categories),
  productId: ObjectId (reference to products),
  tags: [String], // Array of tag strings
  isPublic: Boolean,
  createdBy: ObjectId (reference to users),
  createdAt: Date,
  updatedAt: Date,
  // Vector embedding stored in separate collection for Atlas Vector Search
}
```

### 3. `wikiEmbeddings` Collection (for Atlas Vector Search)
```javascript
{
  _id: ObjectId,
  wikiArticleId: ObjectId (reference to wikiArticles, unique),
  embedding: [Number] (1536 dimensions),
  createdAt: Date
}
```

**Atlas Vector Search Index:**
- Field: `embedding`
- Type: `vectorSearch`
- Dimensions: 1536
- Similarity: `cosine`

### 4. `tickets` Collection
```javascript
{
  _id: ObjectId,
  question: String,
  answer: String,
  status: String, // 'open', 'in_progress', 'resolved', 'closed'
  createdBy: ObjectId (reference to users),
  assignedTo: ObjectId (reference to users),
  createdAt: Date,
  updatedAt: Date,
  resolvedAt: Date
}
```

### 5. `categories` Collection
```javascript
{
  _id: ObjectId,
  name: String (unique),
  description: String,
  createdAt: Date
}
```

### 6. `products` Collection
```javascript
{
  _id: ObjectId,
  name: String,
  description: String,
  createdAt: Date
}
```

## Indexes

### users
- `email`: unique index

### wikiArticles
- `isPublic`: index
- `categoryId`: index
- `productId`: index
- `createdBy`: index
- `tags`: index

### wikiEmbeddings
- `wikiArticleId`: unique index
- `embedding`: vector search index (Atlas Vector Search)

### tickets
- `status`: index
- `createdBy`: index
- `assignedTo`: index

### categories
- `name`: unique index
