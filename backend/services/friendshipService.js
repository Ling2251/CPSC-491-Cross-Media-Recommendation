
const pool = require("../db");

function validateId(value, name) {
  if (
    !Number.isSafeInteger(value) ||
    value < 1 ||
    value > 2147483647
  ) {
    const error = new Error(
      `${name} must be a positive 32-bit integer.`
    );
    error.code = "INVALID_ID";
    throw error;
  }
}

class FriendshipService {
  // ==========================================
  // GET ACCEPTED FRIENDSHIPS
  // ==========================================
  async getFriends(userId) {
  validateId(userId, "userId");

  const result = await pool.query(
    `SELECT
       f.*,
       requester.name AS requester_name,
       receiver.name AS receiver_name
     FROM friendships f
     JOIN users requester ON requester.id = f.requester_id
     JOIN users receiver ON receiver.id = f.receiver_id
     WHERE (f.requester_id = $1 OR f.receiver_id = $1)
       AND f.status = 'accepted'
     ORDER BY f.created_at DESC`,
    [userId]
  );

  return result.rows;
}

async getIncomingRequests(userId) {
  validateId(userId, "userId");

  const result = await pool.query(
    `SELECT
       f.*,
       requester.name AS requester_name,
       receiver.name AS receiver_name
     FROM friendships f
     JOIN users requester ON requester.id = f.requester_id
     JOIN users receiver ON receiver.id = f.receiver_id
     WHERE f.receiver_id = $1
       AND f.status = 'pending'
     ORDER BY f.created_at DESC`,
    [userId]
  );

  return result.rows;
}

async getOutgoingRequests(userId) {
  validateId(userId, "userId");

  const result = await pool.query(
    `SELECT
       f.*,
       requester.name AS requester_name,
       receiver.name AS receiver_name
     FROM friendships f
     JOIN users requester ON requester.id = f.requester_id
     JOIN users receiver ON receiver.id = f.receiver_id
     WHERE f.requester_id = $1
       AND f.status = 'pending'
     ORDER BY f.created_at DESC`,
    [userId]
  );

  return result.rows;
  }

  // ==========================================
  // SEND FRIEND REQUEST
  // ==========================================
  async sendRequest(requesterId, receiverId) {
    validateId(requesterId, "requesterId");
    validateId(receiverId, "receiverId");

    if (requesterId === receiverId) {
      throw new Error(
        "Cannot send a friend request to yourself."
      );
    }

    const result = await pool.query(
      `INSERT INTO friendships
         (requester_id, receiver_id, status)
       VALUES ($1, $2, 'pending')
       ON CONFLICT (
         LEAST(requester_id, receiver_id),
         GREATEST(requester_id, receiver_id)
       )
       DO NOTHING
       RETURNING *`,
      [requesterId, receiverId]
    );

    if (result.rows.length === 0) {
      throw new Error(
        "A friendship or request already exists."
      );
    }

    return result.rows[0];
  }

  // ==========================================
  // ACCEPT FRIEND REQUEST
  // ==========================================
  async acceptRequest(requestId, userId) {
    validateId(requestId, "requestId");
    validateId(userId, "userId");

    const result = await pool.query(
      `UPDATE friendships
       SET status = 'accepted'
       WHERE id = $1
         AND receiver_id = $2
         AND status = 'pending'
       RETURNING *`,
      [requestId, userId]
    );

    if (result.rows.length === 0) {
      throw new Error(
        "Pending request not found or not authorized."
      );
    }

    return result.rows[0];
  }

  // ==========================================
  // DECLINE FRIEND REQUEST
  // ==========================================
  async declineRequest(requestId, userId) {
    validateId(requestId, "requestId");
    validateId(userId, "userId");

    const result = await pool.query(
      `UPDATE friendships
       SET status = 'declined'
       WHERE id = $1
         AND receiver_id = $2
         AND status = 'pending'
       RETURNING *`,
      [requestId, userId]
    );

    if (result.rows.length === 0) {
      throw new Error(
        "Pending request not found or not authorized."
      );
    }

    return result.rows[0];
  }

  // ==========================================
  // CANCEL OUTGOING REQUEST
  // ==========================================
  async cancelRequest(requestId, userId) {
    validateId(requestId, "requestId");
    validateId(userId, "userId");

    const result = await pool.query(
      `DELETE FROM friendships
       WHERE id = $1
         AND requester_id = $2
         AND status = 'pending'
       RETURNING *`,
      [requestId, userId]
    );

    if (result.rows.length === 0) {
      throw new Error(
        "Pending request not found or not authorized."
      );
    }

    return result.rows[0];
  }

  // ==========================================
  // REMOVE ACCEPTED FRIEND
  // ==========================================
  async removeFriend(friendshipId, userId) {
    validateId(friendshipId, "friendshipId");
    validateId(userId, "userId");

    const result = await pool.query(
      `DELETE FROM friendships
       WHERE id = $1
         AND (requester_id = $2 OR receiver_id = $2)
         AND status = 'accepted'
       RETURNING *`,
      [friendshipId, userId]
    );

    if (result.rows.length === 0) {
      throw new Error(
        "Friendship not found or not authorized."
      );
    }

    return result.rows[0];
  }
}

module.exports = new FriendshipService();
