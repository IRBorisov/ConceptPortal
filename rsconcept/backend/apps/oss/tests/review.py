''' Confirm the real projection in API tests. '''


def reviewed(client, url, data):
    ''' Open the preview and retain existing manual text where present. '''
    params = {key: value for key, value in data.items() if key not in ('item_data', 'layout', 'position')}
    response = client.post(url.replace('create-relativization', 'preview-relativization'), params, format='json')
    assert response.status_code == 200, response.data
    draft = response.data
    previous = {row['id']: row['fields'] for row in draft['prior']}
    for proposal in draft['proposals']:
        for field in proposal['missing']:
            previous.setdefault(proposal['id'], {})[field] = 'Reviewed text'
    return {
        'revision': draft['revision'],
        'reviewed': [item['id'] for item in draft['items']],
        'edits': [{key: item[key] for key in ('id', 'term_raw', 'definition_raw', 'convention')}
                  | previous.get(item['id'], {}) | {'clarified': True} for item in draft['items']],
    }
