from flask import Flask, request, jsonify, session
from flask_cors import CORS
from models import db, User, GameScore
from datetime import datetime
import os

app = Flask(__name__)
app.config['SECRET_KEY'] = 'basketball-game-secret-key-2024'
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///basketball.db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

CORS(app, supports_credentials=True)
db.init_app(app)

with app.app_context():
    db.create_all()

@app.route('/api/register', methods=['POST'])
def register():
    data = request.get_json()
    username = data.get('username')
    password = data.get('password')
    
    if not username or not password:
        return jsonify({'success': False, 'message': '用户名和密码不能为空'}), 400
    
    if User.query.filter_by(username=username).first():
        return jsonify({'success': False, 'message': '用户名已存在'}), 400
    
    user = User(username=username)
    user.set_password(password)
    db.session.add(user)
    db.session.commit()
    
    return jsonify({'success': True, 'message': '注册成功'})

@app.route('/api/login', methods=['POST'])
def login():
    data = request.get_json()
    username = data.get('username')
    password = data.get('password')
    
    if not username or not password:
        return jsonify({'success': False, 'message': '用户名和密码不能为空'}), 400
    
    user = User.query.filter_by(username=username).first()
    
    if not user or not user.check_password(password):
        return jsonify({'success': False, 'message': '用户名或密码错误'}), 401
    
    session['user_id'] = user.id
    session['username'] = user.username
    
    return jsonify({
        'success': True, 
        'message': '登录成功',
        'user': {
            'id': user.id,
            'username': user.username
        }
    })

@app.route('/api/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({'success': True, 'message': '已退出登录'})

@app.route('/api/check-auth', methods=['GET'])
def check_auth():
    if 'user_id' in session:
        return jsonify({
            'authenticated': True,
            'user': {
                'id': session['user_id'],
                'username': session['username']
            }
        })
    return jsonify({'authenticated': False})

@app.route('/api/submit-score', methods=['POST'])
def submit_score():
    if 'user_id' not in session:
        return jsonify({'success': False, 'message': '请先登录'}), 401
    
    data = request.get_json()
    score = data.get('score')
    mode = data.get('mode')
    max_combo = data.get('max_combo', 0)
    
    if score is None or not mode:
        return jsonify({'success': False, 'message': '分数和模式不能为空'}), 400
    
    game_score = GameScore(
        user_id=session['user_id'],
        score=score,
        mode=mode,
        max_combo=max_combo
    )
    db.session.add(game_score)
    db.session.commit()
    
    return jsonify({'success': True, 'message': '分数已保存'})

@app.route('/api/leaderboard', methods=['GET'])
def leaderboard():
    mode = request.args.get('mode', 'timed')
    
    scores = GameScore.query.filter_by(mode=mode).order_by(
        GameScore.score.desc()
    ).limit(10).all()
    
    leaderboard_data = []
    for rank, score in enumerate(scores, 1):
        leaderboard_data.append({
            'rank': rank,
            'username': score.user.username,
            'score': score.score,
            'max_combo': score.max_combo,
            'date': score.created_at.strftime('%Y-%m-%d %H:%M')
        })
    
    return jsonify({
        'success': True,
        'leaderboard': leaderboard_data
    })

@app.route('/api/user-best-score', methods=['GET'])
def user_best_score():
    if 'user_id' not in session:
        return jsonify({'success': False, 'message': '请先登录'}), 401
    
    mode = request.args.get('mode', 'timed')
    
    best_score = GameScore.query.filter_by(
        user_id=session['user_id'],
        mode=mode
    ).order_by(GameScore.score.desc()).first()
    
    return jsonify({
        'success': True,
        'best_score': best_score.score if best_score else 0,
        'best_combo': best_score.max_combo if best_score else 0
    })

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
